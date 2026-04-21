import type { Express } from "express";
import type { Server } from "node:http";
import { spawn } from "node:child_process";
import { storage, seedIfEmpty } from "./storage";
import { insertHabitSchema, type InsertTask } from "@shared/schema";
import { z } from "zod";

// ---------- Helpers ----------
// The app's "today" is seeded as Monday, April 20, 2026 (Toronto).
// We use this constant so streaks, habit toggles, schedules, and the greeting line up.
const TODAY_ISO = "2026-04-20";

function todayIso(): string {
  return TODAY_ISO;
}

function isoPlus(days: number): string {
  const d = new Date(TODAY_ISO + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------- Task templates ----------
const TASK_TEMPLATES: Record<string, { title: string; duration: number }[]> = {
  fitness: [
    { title: "45-min strength training", duration: 45 },
    { title: "Hit 10,000 steps", duration: 60 },
    { title: "20-min mobility routine", duration: 20 },
    { title: "Evening run — 5 km", duration: 30 },
    { title: "Log today's workout in journal", duration: 10 },
    { title: "Stretch for 15 min before bed", duration: 15 },
  ],
  finance: [
    { title: "Review weekly spending vs. budget", duration: 15 },
    { title: "Move $100 to savings account", duration: 5 },
    { title: "Check investment portfolio", duration: 10 },
    { title: "Categorise yesterday's transactions", duration: 10 },
    { title: "Plan meals to cut grocery spend", duration: 20 },
    { title: "Cancel one unused subscription", duration: 10 },
  ],
  learning: [
    { title: "Operating Systems — finish chapter 7", duration: 60 },
    { title: "Solve 2 algorithm problems on LeetCode", duration: 45 },
    { title: "Watch 1 CS lecture video", duration: 50 },
    { title: "Review lecture notes from last week", duration: 30 },
    { title: "Read 30 min of a technical book", duration: 30 },
    { title: "Contribute to a side project", duration: 60 },
  ],
  general: [
    { title: "Inbox zero — process emails", duration: 20 },
    { title: "Plan tomorrow's top 3 priorities", duration: 10 },
    { title: "Tidy desk and shut down properly", duration: 10 },
    { title: "10-min walk outside for fresh air", duration: 10 },
    { title: "Call family or a friend", duration: 20 },
  ],
};

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateTasks(mode: "daily" | "weekly"): InsertTask[] {
  const pickFrom = (cat: string, n: number) =>
    shuffle(TASK_TEMPLATES[cat]).slice(0, n).map((t) => ({ ...t, category: cat }));
  const count = mode === "weekly" ? 6 : 5;
  let picks: { title: string; duration: number; category: string }[] = [];
  if (mode === "daily") {
    picks = [
      ...pickFrom("fitness", 1),
      ...pickFrom("finance", 1),
      ...pickFrom("learning", 2),
      ...pickFrom("general", 1),
    ];
  } else {
    picks = [
      ...pickFrom("fitness", 2),
      ...pickFrom("finance", 1),
      ...pickFrom("learning", 2),
      ...pickFrom("general", 1),
    ];
  }
  // Scale duration for weekly
  if (mode === "weekly") {
    picks = picks.map((p) => ({ ...p, duration: p.duration * 2 }));
  }
  return shuffle(picks).slice(0, count).map((p) => ({
    title: p.title,
    category: p.category,
    duration: p.duration,
    mode,
  }));
}

// ---------- Weather cache ----------
let weatherCache: { at: number; data: any } | null = null;
const WEATHER_TTL_MS = 15 * 60 * 1000;

async function fetchWeather(): Promise<any> {
  if (weatherCache && Date.now() - weatherCache.at < WEATHER_TTL_MS) {
    return weatherCache.data;
  }
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=43.65&longitude=-79.38&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=America/Toronto&forecast_days=4";
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`weather ${res.status}`);
    const data = await res.json();
    weatherCache = { at: Date.now(), data };
    return data;
  } catch (e) {
    // Graceful fallback so the UI still renders offline
    const fallback = {
      current: { temperature_2m: 9, weather_code: 3 },
      daily: {
        time: [isoPlus(0), isoPlus(1), isoPlus(2), isoPlus(3)],
        weather_code: [3, 61, 2, 1],
        temperature_2m_max: [11, 8, 12, 14],
        temperature_2m_min: [3, 2, 4, 6],
      },
      _offline: true,
    };
    weatherCache = { at: Date.now(), data: fallback };
    return fallback;
  }
}

// ---------- Google Calendar via connector ----------
// Calls the user's connected gcal tool via the external-tool CLI. The CLI is
// authenticated on every incoming request by the site proxy, so we just shell
// out per request. 60s in-memory cache to avoid hammering the connector.
type RawGcalEvent = {
  event_id?: string;
  title?: string;
  start?: string;
  end?: string;
  is_all_day?: boolean;
  location?: string | null;
  description?: string | null;
  link?: string;
};

function callExternalTool(sourceId: string, toolName: string, args: unknown): Promise<any> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ source_id: sourceId, tool_name: toolName, arguments: args });
    const proc = spawn("external-tool", ["call", payload]);
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (b) => (stdout += b.toString()));
    proc.stderr.on("data", (b) => (stderr += b.toString()));
    proc.on("close", (code) => {
      if (code !== 0) {
        try {
          const parsed = JSON.parse(stderr);
          return reject(new Error(parsed?.error ?? stderr ?? `exit ${code}`));
        } catch {
          return reject(new Error(stderr || `exit ${code}`));
        }
      }
      try { resolve(JSON.parse(stdout)); }
      catch (e: any) { reject(new Error(`bad json from external-tool: ${e.message}`)); }
    });
    proc.on("error", reject);
  });
}

function inferEventType(title: string, description: string | null | undefined): string {
  const t = (title + " " + (description ?? "")).toLowerCase();
  if (/(exam|midterm|final|quiz|test)\b/.test(t)) return "exam";
  if (/(lecture|class|tutorial|seminar|lab)\b/.test(t)) return "class";
  if (/(gym|workout|run|jiu-?jitsu|bjj|yoga|training|tournament|practice)\b/.test(t)) return "fitness";
  if (/(birthday|dinner|lunch|brunch|drinks|party|date|call mom|call dad|family)\b/.test(t)) return "personal";
  if (/(stand-?up|standup|1:1|one-on-one|review|interview|meeting|sync|call|zoom)\b/.test(t)) return "meeting";
  return "meeting";
}

function toTorontoParts(iso: string): { date: string; time: string; ms: number } {
  // Returns the local Toronto date (YYYY-MM-DD) and HH:MM for a given ISO string.
  const d = new Date(iso);
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = fmt.formatToParts(d).reduce<Record<string, string>>((acc, p) => {
    if (p.type !== "literal") acc[p.type] = p.value;
    return acc;
  }, {});
  let hour = parts.hour;
  if (hour === "24") hour = "00";
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}`,
    ms: d.getTime(),
  };
}

let calendarCache: { at: number; data: any } | null = null;
const CALENDAR_TTL_MS = 60 * 1000;

async function fetchCalendarEvents(): Promise<any> {
  if (calendarCache && Date.now() - calendarCache.at < CALENDAR_TTL_MS) {
    return calendarCache.data;
  }

  // "Today" in Toronto — we compute from the real wall clock so the dashboard
  // shows what's actually upcoming, independent of the seeded TODAY_ISO used
  // elsewhere in the app.
  const nowParts = toTorontoParts(new Date().toISOString());
  const startIso = `${nowParts.date}T00:00:00-04:00`;
  const endDate = new Date(nowParts.date + "T00:00:00-04:00");
  endDate.setDate(endDate.getDate() + 4); // today + next 3 full days
  const endY = endDate.getFullYear();
  const endM = String(endDate.getMonth() + 1).padStart(2, "0");
  const endD = String(endDate.getDate()).padStart(2, "0");
  const endIso = `${endY}-${endM}-${endD}T23:59:59-04:00`;

  try {
    const res = await callExternalTool("gcal", "search_calendar", {
      queries: [""],
      start_date: startIso,
      end_date: endIso,
    });

    const raw: RawGcalEvent[] = res?.calendar_event_list?.events ?? [];
    const mapped = raw.map((e, idx) => {
      // All-day events come back as UTC midnight, which shifts the date when we
      // convert to Toronto. Keep the original calendar date for all-day events.
      let date: string;
      let time: string;
      let durationMin = 0;
      if (e.is_all_day && e.start) {
        date = e.start.slice(0, 10); // YYYY-MM-DD directly
        time = "all-day";
        durationMin = 1440;
      } else {
        const startP = toTorontoParts(e.start ?? "");
        const endP = toTorontoParts(e.end ?? "");
        date = startP.date;
        time = startP.time;
        durationMin = Math.max(0, Math.round((endP.ms - startP.ms) / 60000));
      }
      return {
        id: e.event_id ?? `evt-${idx}`,
        date,
        time,
        duration: durationMin,
        title: e.title ?? "(untitled)",
        type: inferEventType(e.title ?? "", e.description),
        location: e.location ?? null,
        link: e.link ?? null,
        isAllDay: !!e.is_all_day,
      };
    });

    const payload = { today: nowParts.date, events: mapped, source: "gcal" as const };
    calendarCache = { at: Date.now(), data: payload };
    return payload;
  } catch (err: any) {
    // Auth lost or connector failed — return empty with an error flag so the UI
    // can show a friendly reconnect prompt.
    const payload = {
      today: nowParts.date,
      events: [],
      source: "error" as const,
      error: err?.message ?? "calendar unavailable",
    };
    calendarCache = { at: Date.now(), data: payload };
    return payload;
  }
}

// ---------- Curated news (April 2026) ----------
const NEWS: Record<string, { title: string; source: string; minutesAgo: number; url: string }[]> = {
  tech: [
    { title: "Apple unveils M5 chip with on-device generative AI acceleration", source: "The Verge", minutesAgo: 42, url: "https://www.theverge.com/" },
    { title: "OpenAI and Anthropic publish shared benchmark for agentic safety", source: "TechCrunch", minutesAgo: 95, url: "https://techcrunch.com/" },
    { title: "Rust 2.0 roadmap focuses on async ergonomics and GPU targets", source: "InfoQ", minutesAgo: 180, url: "https://www.infoq.com/" },
    { title: "Figma ships real-time multiplayer coding in Dev Mode", source: "The Verge", minutesAgo: 240, url: "https://www.theverge.com/" },
    { title: "Chrome to enforce memory-safe extension APIs in version 140", source: "Ars Technica", minutesAgo: 360, url: "https://arstechnica.com/" },
  ],
  world: [
    { title: "COP31 negotiators reach draft agreement on methane cuts", source: "Reuters", minutesAgo: 55, url: "https://www.reuters.com/" },
    { title: "EU finalises AI Act enforcement guidelines after long consultation", source: "BBC", minutesAgo: 120, url: "https://www.bbc.com/" },
    { title: "Tokyo launches city-wide hydrogen transit pilot", source: "NHK", minutesAgo: 200, url: "https://www3.nhk.or.jp/nhkworld/" },
    { title: "Mars Sample Return mission receives renewed funding", source: "BBC", minutesAgo: 310, url: "https://www.bbc.com/" },
    { title: "Global refugee pact reopens for signatures in Geneva", source: "Reuters", minutesAgo: 420, url: "https://www.reuters.com/" },
  ],
  business: [
    { title: "Markets rally as spring CPI prints below consensus", source: "Bloomberg", minutesAgo: 30, url: "https://www.bloomberg.com/" },
    { title: "Shopify posts record Q1, beats on international merchants", source: "The Globe and Mail", minutesAgo: 75, url: "https://www.theglobeandmail.com/" },
    { title: "Bank of Canada holds rate at 2.50% but signals flexibility", source: "Reuters", minutesAgo: 140, url: "https://www.reuters.com/" },
    { title: "Nvidia opens Toronto AI research hub, hiring 300", source: "Financial Post", minutesAgo: 260, url: "https://financialpost.com/" },
    { title: "Oil dips below $62 as inventories surprise to the upside", source: "Bloomberg", minutesAgo: 330, url: "https://www.bloomberg.com/" },
  ],
};

// ---------- Plaid finance (via connector) ----------
// Parses the prompt/CSV responses from the `plaid` connector into structured
// JSON the frontend can render as charts and tiles.

type Account = {
  name: string;
  institution: string;
  type: string;
  currency: string;
  balance: number;
  available: number | null;
};

type BalancesPayload = {
  accounts: Account[];
  currency: string;
  assets: number;
  liabilities: number;
  netTotal: number;
  asOf: string;
};

function parseNumber(s: string): number {
  // Handles "CAD 1,420.32", "$123.45", "—", "1,200"
  const cleaned = s.replace(/[A-Za-z$€£¥,\s]/g, "").trim();
  if (!cleaned || cleaned === "—" || cleaned === "-") return NaN;
  const n = parseFloat(cleaned);
  return isNaN(n) ? NaN : n;
}

function parseBalancesMarkdown(md: string): BalancesPayload {
  const lines = md.split("\n").map((l) => l.trim()).filter(Boolean);
  const accounts: Account[] = [];
  let currency = "CAD";
  let assets = 0;
  let liabilities = 0;
  let netTotal = 0;

  for (const line of lines) {
    // Table rows: | Account | Institution | Type | Currency | Balance | Available |
    if (line.startsWith("|") && !line.includes("---") && !line.toLowerCase().includes("account |")) {
      const cells = line.split("|").map((c) => c.trim()).filter((c, i, arr) => i !== 0 && i !== arr.length - 1);
      if (cells.length >= 5) {
        const [name, institution, type, cur, bal, avail] = cells;
        const balNum = parseNumber(bal);
        if (!isNaN(balNum)) {
          accounts.push({
            name,
            institution: institution || "",
            type,
            currency: cur,
            balance: balNum,
            available: !isNaN(parseNumber(avail ?? "")) ? parseNumber(avail) : null,
          });
        }
      }
    }
    // Summary lines: **CAD** — Assets: CAD 1,455.03
    const assetsMatch = line.match(/\*\*(\w+)\*\*\s*[—-]\s*Assets?:\s*\w+\s+([\d,\.]+)/i);
    if (assetsMatch) {
      currency = assetsMatch[1];
      assets = parseNumber(assetsMatch[2]);
    }
    const liabMatch = line.match(/Liabilit(?:y|ies):\s*\w+\s+([\d,\.]+)/i);
    if (liabMatch) liabilities = parseNumber(liabMatch[1]);
    const netMatch = line.match(/Net Total:\s*\w+\s+([\d,\.-]+)/i);
    if (netMatch) netTotal = parseNumber(netMatch[1]);
  }

  return { accounts, currency, assets, liabilities, netTotal, asOf: new Date().toISOString() };
}

function parseCsv(csv: string): Record<string, string>[] {
  // Minimal CSV parser — handles the plain header/value format plaid returns.
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = cells[i] ?? ""));
    return row;
  });
}

// Pretty labels for Plaid's SCREAMING_CATEGORIES
const CATEGORY_LABELS: Record<string, string> = {
  INCOME: "Income",
  TRANSFER_IN: "Transfers in",
  TRANSFER_OUT: "Transfers out",
  LOAN_PAYMENTS: "Loan payments",
  BANK_FEES: "Bank fees",
  ENTERTAINMENT: "Entertainment",
  FOOD_AND_DRINK: "Food & drink",
  GENERAL_MERCHANDISE: "Shopping",
  HOME_IMPROVEMENT: "Home",
  MEDICAL: "Medical",
  PERSONAL_CARE: "Personal care",
  GENERAL_SERVICES: "Services",
  GOVERNMENT_AND_NON_PROFIT: "Government",
  TRANSPORTATION: "Transport",
  TRAVEL: "Travel",
  RENT_AND_UTILITIES: "Rent & utilities",
  OTHER: "Other",
};

// Categories treated as real spending (exclude income, internal transfers, and
// loan payments so the "spending" views aren't dominated by paycheque movement).
const SPEND_CATEGORIES = new Set([
  "FOOD_AND_DRINK",
  "GENERAL_MERCHANDISE",
  "HOME_IMPROVEMENT",
  "MEDICAL",
  "PERSONAL_CARE",
  "GENERAL_SERVICES",
  "GOVERNMENT_AND_NON_PROFIT",
  "TRANSPORTATION",
  "TRAVEL",
  "RENT_AND_UTILITIES",
  "ENTERTAINMENT",
  "BANK_FEES",
  "OTHER",
]);

type FinancePayload = {
  source: "plaid" | "error";
  currency: string;
  net: { assets: number; liabilities: number; netTotal: number };
  accounts: Account[];
  monthly: { month: string; total: number; count: number }[]; // last 6 months, chronological
  categoriesThisMonth: { category: string; label: string; total: number; count: number }[];
  spendingThisMonth: number;
  incomeThisMonth: number;
  asOf: string;
  error?: string;
};

let financeCache: { at: number; data: FinancePayload } | null = null;
const FINANCE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

async function fetchFinance(): Promise<FinancePayload> {
  if (financeCache && Date.now() - financeCache.at < FINANCE_TTL_MS) {
    return financeCache.data;
  }

  const now = new Date();
  const monthsBack = 6;
  const start = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1);
  const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01`;
  const endIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const thisMonthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  try {
    const [balRes, monthRes, catRes] = await Promise.all([
      callExternalTool("plaid", "account_balance", {}),
      callExternalTool("plaid", "transaction_history", {
        group_by: "month",
        start_date: startIso,
        end_date: endIso,
      }),
      callExternalTool("plaid", "transaction_history", {
        group_by: "category",
        start_date: thisMonthStart,
        end_date: endIso,
      }),
    ]);

    const balances = parseBalancesMarkdown(balRes?.prompt ?? "");

    // Months: CSV has Group,Total,Count,Avg
    const monthCsv = monthRes?.csv_files?.[0]?.content ?? "";
    const monthRows = parseCsv(monthCsv);
    const monthMap = new Map<string, { total: number; count: number }>();
    for (const row of monthRows) {
      const k = row["Group"];
      const total = parseFloat(row["Total"] ?? "0");
      const count = parseInt(row["Count"] ?? "0", 10) || 0;
      if (k && !isNaN(total)) monthMap.set(k, { total, count });
    }
    // Build continuous last-6-months series (fill missing with 0)
    const monthly: { month: string; total: number; count: number }[] = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const k = monthKey(d);
      const v = monthMap.get(k) ?? { total: 0, count: 0 };
      monthly.push({ month: k, total: v.total, count: v.count });
    }

    // Categories this month
    const catCsv = catRes?.csv_files?.[0]?.content ?? "";
    const catRows = parseCsv(catCsv);
    const rawCats = catRows
      .map((r) => ({
        category: r["Group"],
        label: CATEGORY_LABELS[r["Group"]] ?? r["Group"],
        total: parseFloat(r["Total"] ?? "0"),
        count: parseInt(r["Count"] ?? "0", 10) || 0,
      }))
      .filter((c) => c.category && !isNaN(c.total));

    const spendingThisMonth = rawCats
      .filter((c) => SPEND_CATEGORIES.has(c.category))
      .reduce((s, c) => s + c.total, 0);
    const incomeRow = rawCats.find((c) => c.category === "INCOME");
    const incomeThisMonth = incomeRow?.total ?? 0;
    const categoriesThisMonth = rawCats
      .filter((c) => SPEND_CATEGORIES.has(c.category))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const payload: FinancePayload = {
      source: "plaid",
      currency: balances.currency,
      net: { assets: balances.assets, liabilities: balances.liabilities, netTotal: balances.netTotal },
      accounts: balances.accounts,
      monthly,
      categoriesThisMonth,
      spendingThisMonth,
      incomeThisMonth,
      asOf: new Date().toISOString(),
    };
    financeCache = { at: Date.now(), data: payload };
    return payload;
  } catch (err: any) {
    const payload: FinancePayload = {
      source: "error",
      currency: "CAD",
      net: { assets: 0, liabilities: 0, netTotal: 0 },
      accounts: [],
      monthly: [],
      categoriesThisMonth: [],
      spendingThisMonth: 0,
      incomeThisMonth: 0,
      asOf: new Date().toISOString(),
      error: err?.message ?? "finance unavailable",
    };
    financeCache = { at: Date.now(), data: payload };
    return payload;
  }
}

// ---------- Register routes ----------
export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Seed on startup
  seedIfEmpty();

  // If tasks are empty, preseed daily + weekly
  if (storage.getTasks("daily").length === 0) {
    storage.replaceTasks("daily", generateTasks("daily"));
  }
  if (storage.getTasks("weekly").length === 0) {
    storage.replaceTasks("weekly", generateTasks("weekly"));
  }

  // Habits
  app.get("/api/habits", (_req, res) => {
    const all = storage.getHabits();
    const today = todayIso();
    // Pull last 7 days for mini-grid
    const start = isoPlus(-6);
    const completions = storage.getCompletionsForRange(start, today);
    const byHabit: Record<number, string[]> = {};
    for (const c of completions) {
      if (!byHabit[c.habitId]) byHabit[c.habitId] = [];
      byHabit[c.habitId].push(c.date);
    }
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) days.push(isoPlus(-i));

    const enriched = all.map((h) => ({
      ...h,
      completedToday: (byHabit[h.id] ?? []).includes(today),
      last7: days.map((d) => ({ date: d, done: (byHabit[h.id] ?? []).includes(d) })),
    }));
    res.json(enriched);
  });

  app.post("/api/habits", (req, res) => {
    try {
      const body = insertHabitSchema.parse(req.body);
      const created = storage.createHabit(body);
      res.json(created);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.delete("/api/habits/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "invalid id" });
    storage.deleteHabit(id);
    res.json({ ok: true });
  });

  app.post("/api/habits/:id/toggle", (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "invalid id" });
    const result = storage.toggleHabitToday(id, todayIso());
    res.json(result);
  });

  // Goals
  app.get("/api/goals", (_req, res) => {
    res.json(storage.getGoals());
  });

  const goalPatchSchema = z.object({
    current: z.number().int().min(0).optional(),
    target: z.number().int().min(0).optional(),
    label: z.string().optional(),
  });

  app.patch("/api/goals/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "invalid id" });
    try {
      const patch = goalPatchSchema.parse(req.body);
      const updated = storage.updateGoal(id, patch);
      if (!updated) return res.status(404).json({ error: "not found" });
      res.json(updated);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // Tasks
  app.get("/api/tasks", (req, res) => {
    const mode = (req.query.mode as string) || "daily";
    res.json(storage.getTasks(mode));
  });

  app.post("/api/tasks/generate", (req, res) => {
    const mode = ((req.query.mode as string) || "daily") as "daily" | "weekly";
    const items = generateTasks(mode);
    const result = storage.replaceTasks(mode, items);
    res.json(result);
  });

  app.post("/api/tasks/:id/toggle", (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "invalid id" });
    const updated = storage.toggleTask(id);
    if (!updated) return res.status(404).json({ error: "not found" });
    res.json(updated);
  });

  // Finance — real data via the plaid connector
  app.get("/api/finance", async (_req, res) => {
    try {
      const data = await fetchFinance();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ error: e?.message ?? "finance failed" });
    }
  });

  // Calendar — real events from Google Calendar via the gcal connector
  app.get("/api/calendar/events", async (_req, res) => {
    try {
      const data = await fetchCalendarEvents();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ error: e?.message ?? "calendar failed" });
    }
  });

  // Weather
  app.get("/api/weather", async (_req, res) => {
    try {
      const data = await fetchWeather();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // News
  app.get("/api/news", (_req, res) => {
    res.json(NEWS);
  });

  // App "today" — handy for frontend so it matches backend seed
  app.get("/api/today", (_req, res) => {
    res.json({ today: todayIso() });
  });

  return httpServer;
}
