import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { Goal, FinanceResponse } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Pencil, Check, TrendingUp, TrendingDown, AlertCircle } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid,
} from "recharts";

type Category = "fitness" | "finance" | "learning";

const categoryMeta: Record<Category, { label: string; color: string; hslVar: string }> = {
  fitness: { label: "Fitness", color: "text-emerald-500 dark:text-emerald-400", hslVar: "152 55% 55%" },
  finance: { label: "Finance", color: "text-amber-500 dark:text-amber-400", hslVar: "38 92% 62%" },
  learning: { label: "Learning", color: "text-sky-500 dark:text-sky-400", hslVar: "202 90% 65%" },
};

// Sample time-series data matched to seed goals. (Our app "today" is 2026-04-20.)
const stepsData = [
  { day: "Tue", steps: 7800 },
  { day: "Wed", steps: 9400 },
  { day: "Thu", steps: 10200 },
  { day: "Fri", steps: 6700 },
  { day: "Sat", steps: 11500 },
  { day: "Sun", steps: 5200 },
  { day: "Mon", steps: 6420 },
];
const savingsData = [
  { week: "W1", saved: 220 },
  { week: "W2", saved: 410 },
  { week: "W3", saved: 780 },
  { week: "W4", saved: 1200 },
];
const studyData = [
  { day: "Tue", hrs: 1.5 },
  { day: "Wed", hrs: 2.0 },
  { day: "Thu", hrs: 0.5 },
  { day: "Fri", hrs: 1.2 },
  { day: "Sat", hrs: 2.5 },
  { day: "Sun", hrs: 0.8 },
  { day: "Mon", hrs: 0.5 },
];

function formatValue(g: Goal): string {
  if (g.unit === "$") return `$${g.current.toLocaleString()} / $${g.target.toLocaleString()}`;
  if (g.unit === "%") return `${g.current}% / ${g.target}%`;
  return `${g.current.toLocaleString()} / ${g.target.toLocaleString()} ${g.unit}`.trim();
}

function AnimatedProgress({ value, color }: { value: number; color: string }) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setPct(Math.min(100, Math.max(0, value))));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%`, backgroundColor: `hsl(${color})` }}
      />
    </div>
  );
}

function GoalRow({ goal }: { goal: Goal }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState(String(goal.target));
  const [current, setCurrent] = useState(String(goal.current));
  const meta = categoryMeta[goal.category as Category] ?? categoryMeta.fitness;

  const mut = useMutation({
    mutationFn: async () => {
      const t = parseInt(target, 10);
      const c = parseInt(current, 10);
      const res = await apiRequest("PATCH", `/api/goals/${goal.id}`, {
        target: isNaN(t) ? goal.target : t,
        current: isNaN(c) ? goal.current : c,
      });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/goals"] });
      setEditing(false);
    },
  });

  const pct = goal.target === 0 ? 0 : (goal.current / goal.target) * 100;

  return (
    <div className="rounded-xl border border-border/50 bg-background/40 p-4" data-testid={`goal-row-${goal.id}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-medium" data-testid={`text-goal-label-${goal.id}`}>{goal.label}</span>
          <span className={`text-xs ${meta.color}`} data-testid={`text-goal-value-${goal.id}`}>{formatValue(goal)}</span>
        </div>
        <button
          onClick={() => setEditing((v) => !v)}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Edit goal"
          data-testid={`button-edit-goal-${goal.id}`}
        >
          {editing ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
        </button>
      </div>
      <AnimatedProgress value={pct} color={meta.hslVar} />
      {editing && (
        <div className="mt-3 flex items-center gap-2">
          <Input
            type="number"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="Current"
            className="h-8 text-xs"
            data-testid={`input-current-${goal.id}`}
          />
          <span className="text-xs text-muted-foreground">/</span>
          <Input
            type="number"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Target"
            className="h-8 text-xs"
            data-testid={`input-target-${goal.id}`}
          />
          <Button size="sm" onClick={() => mut.mutate()} disabled={mut.isPending} data-testid={`button-save-goal-${goal.id}`}>Save</Button>
        </div>
      )}
    </div>
  );
}

function formatCAD(n: number): string {
  const rounded = Math.round(n);
  return `$${rounded.toLocaleString("en-CA")}`;
}

function formatMonthLabel(ym: string): string {
  // ym is "2026-04"
  const [y, m] = ym.split("-").map((s) => parseInt(s, 10));
  if (!y || !m) return ym;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
}

function FinanceTab() {
  const { data, isLoading, isError } = useQuery<FinanceResponse>({
    queryKey: ["/api/finance"],
  });
  const accent = `hsl(${categoryMeta.finance.hslVar})`;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !data || data.source === "error") {
    return (
      <div className="rounded-xl border border-border/50 bg-background/40 p-5" data-testid="finance-error">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-4 w-4 mt-0.5 text-amber-500 dark:text-amber-400" />
          <div>
            <p className="text-sm font-medium">Couldn&apos;t load finance data</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data?.error ?? "Check that your Plaid connector is still connected, then refresh the page."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const currency = data.currency || "CAD";
  const net = data.net;
  const netPositive = net.netTotal >= 0;
  const asOf = data.asOf ? new Date(data.asOf) : null;
  const asOfLabel = asOf
    ? asOf.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" })
    : null;

  const chartData = data.monthly.map((m) => ({
    month: formatMonthLabel(m.month),
    total: Math.round(m.total),
  }));

  const topAccounts = [...data.accounts].sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 6);
  const topCats = data.categoriesThisMonth.slice(0, 6);
  const maxCatTotal = Math.max(1, ...topCats.map((c) => c.total));

  return (
    <div className="space-y-4" data-testid="finance-tab">
      {/* Sync indicator */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
          </span>
          <span data-testid="text-finance-sync">Synced with Scotiabank via Plaid</span>
        </div>
        {asOfLabel && <span>as of {asOfLabel}</span>}
      </div>

      {/* Net worth hero */}
      <div className="rounded-xl border border-border/50 bg-background/40 p-5" data-testid="finance-networth">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Net worth</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xl font-semibold" data-testid="text-net-total">{formatCAD(net.netTotal)}</span>
              <span className="text-xs text-muted-foreground">{currency}</span>
              {netPositive ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 text-right">
            <div>
              <div className="text-xs text-muted-foreground">Assets</div>
              <div className="text-sm font-medium text-emerald-500 dark:text-emerald-400" data-testid="text-assets">
                {formatCAD(net.assets)}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Liabilities</div>
              <div className="text-sm font-medium text-rose-500 dark:text-rose-400" data-testid="text-liabilities">
                {formatCAD(net.liabilities)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* This month in/out */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-border/50 bg-background/40 p-4" data-testid="finance-income">
          <div className="text-xs text-muted-foreground">Income this month</div>
          <div className="mt-1 text-base font-semibold text-emerald-500 dark:text-emerald-400">
            {formatCAD(data.incomeThisMonth)}
          </div>
        </div>
        <div className="rounded-xl border border-border/50 bg-background/40 p-4" data-testid="finance-spending">
          <div className="text-xs text-muted-foreground">Spending this month</div>
          <div className="mt-1 text-base font-semibold" style={{ color: accent }}>
            {formatCAD(data.spendingThisMonth)}
          </div>
        </div>
      </div>

      {/* Accounts */}
      <div className="rounded-xl border border-border/50 bg-background/40 p-4" data-testid="finance-accounts">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Accounts</span>
          <span className="text-xs text-muted-foreground">{data.accounts.length} total</span>
        </div>
        <ul className="space-y-2">
          {topAccounts.map((a, i) => {
            const isCredit = (a.type || "").toLowerCase().includes("credit");
            return (
              <li
                key={`${a.name}-${i}`}
                className="flex items-center justify-between gap-3 text-sm"
                data-testid={`account-row-${i}`}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{a.name}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {[a.institution, a.type].filter(Boolean).join(" · ") || "Account"}
                  </div>
                </div>
                <div className={`font-medium tabular-nums ${isCredit ? "text-rose-500 dark:text-rose-400" : ""}`}>
                  {isCredit ? "-" : ""}
                  {formatCAD(Math.abs(a.balance))}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Monthly spending chart */}
      <div className="rounded-xl border border-border/50 bg-background/30 p-4" data-testid="finance-chart">
        <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Spending trend · 6 months
        </div>
        <div className="h-40 w-full">
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ left: -15, right: 8, top: 6, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: "hsl(var(--muted) / 0.5)" }}
                contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(v: number) => [formatCAD(v), "Spent"]}
              />
              <Bar dataKey="total" fill={accent} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top categories this month */}
      {topCats.length > 0 && (
        <div className="rounded-xl border border-border/50 bg-background/40 p-4" data-testid="finance-categories">
          <div className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Top categories · this month
          </div>
          <ul className="space-y-2.5">
            {topCats.map((c, i) => {
              const pct = Math.min(100, (c.total / maxCatTotal) * 100);
              return (
                <li key={c.category} className="space-y-1" data-testid={`category-row-${i}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{c.label}</span>
                    <span className="tabular-nums text-muted-foreground">{formatCAD(c.total)}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-[width] duration-700 ease-out"
                      style={{ width: `${pct}%`, backgroundColor: accent }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Chart({ category }: { category: Category }) {
  const meta = categoryMeta[category];
  const stroke = `hsl(${meta.hslVar})`;
  if (category === "fitness") {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer>
          <BarChart data={stepsData} margin={{ left: -15, right: 8, top: 6, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: "hsl(var(--muted) / 0.5)" }}
              contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
            />
            <Bar dataKey="steps" fill={stroke} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
  if (category === "finance") {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer>
          <LineChart data={savingsData} margin={{ left: -15, right: 8, top: 6, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="week" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
            />
            <Line type="monotone" dataKey="saved" stroke={stroke} strokeWidth={2.5} dot={{ r: 3, fill: stroke }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer>
        <BarChart data={studyData} margin={{ left: -15, right: 8, top: 6, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: "hsl(var(--muted) / 0.5)" }}
            contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
          />
          <Bar dataKey="hrs" fill={stroke} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GoalsCard() {
  const { data: goals, isLoading } = useQuery<Goal[]>({ queryKey: ["/api/goals"] });
  const [tab, setTab] = useState<Category>("fitness");

  const byCat = (c: Category) => (goals ?? []).filter((g) => g.category === c);

  return (
    <Card className="rounded-2xl border-border/40 p-5 sm:p-6 card-hairline fade-in" data-testid="card-goals">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Goals &amp; progress</h2>
          <p className="text-xs text-muted-foreground">Track the pillars. Edit targets inline.</p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Category)}>
        <TabsList className="bg-muted/50" data-testid="tabs-goals">
          <TabsTrigger value="fitness" data-testid="tab-fitness">Fitness</TabsTrigger>
          <TabsTrigger value="finance" data-testid="tab-finance">Finance</TabsTrigger>
          <TabsTrigger value="learning" data-testid="tab-learning">Learning</TabsTrigger>
        </TabsList>
        {(["fitness", "learning"] as Category[]).map((c) => (
          <TabsContent key={c} value={c} className="mt-4 space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              {isLoading && <><Skeleton className="h-20 w-full rounded-xl" /><Skeleton className="h-20 w-full rounded-xl" /></>}
              {byCat(c).map((g) => (<GoalRow key={g.id} goal={g} />))}
            </div>
            <div className="rounded-xl border border-border/50 bg-background/30 p-4">
              <Chart category={c} />
            </div>
          </TabsContent>
        ))}
        <TabsContent value="finance" className="mt-4">
          <FinanceTab />
        </TabsContent>
      </Tabs>
    </Card>
  );
}
