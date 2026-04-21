import {
  habits,
  habitCompletions,
  goals,
  tasks,
  type Habit,
  type InsertHabit,
  type HabitCompletion,
  type Goal,
  type InsertGoal,
  type Task,
  type InsertTask,
} from "@shared/schema";
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, and, sql, inArray } from "drizzle-orm";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");

// Create tables if they don't exist (simple bootstrap so we don't need migrations)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'Sparkles',
    streak INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS habit_completions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    habit_id INTEGER NOT NULL,
    date TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    key TEXT NOT NULL,
    label TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    current INTEGER NOT NULL DEFAULT 0,
    target INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    duration INTEGER NOT NULL DEFAULT 30,
    mode TEXT NOT NULL DEFAULT 'daily',
    completed INTEGER NOT NULL DEFAULT 0
  );
`);

export const db = drizzle(sqlite);

export interface IStorage {
  // Habits
  getHabits(): Habit[];
  createHabit(h: InsertHabit): Habit;
  deleteHabit(id: number): void;
  toggleHabitToday(id: number, date: string): { completed: boolean; streak: number };
  getCompletionsForRange(startDate: string, endDate: string): HabitCompletion[];
  // Goals
  getGoals(): Goal[];
  updateGoal(id: number, patch: Partial<InsertGoal>): Goal | undefined;
  // Tasks
  getTasks(mode: string): Task[];
  replaceTasks(mode: string, items: InsertTask[]): Task[];
  toggleTask(id: number): Task | undefined;
}

function computeStreak(habitId: number, today: string): number {
  // Walk back day-by-day from today; count consecutive completions.
  const rows = db
    .select()
    .from(habitCompletions)
    .where(eq(habitCompletions.habitId, habitId))
    .all();
  const dateSet = new Set(rows.map((r) => r.date));
  let streak = 0;
  const d = new Date(today + "T00:00:00");
  // If today not completed, streak is based on previous consecutive days (including 0 if none).
  while (true) {
    const iso = d.toISOString().slice(0, 10);
    if (dateSet.has(iso)) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    } else {
      // If today is missing but yesterday was completed, we still report the run that ended yesterday
      if (streak === 0 && iso === today) {
        d.setDate(d.getDate() - 1);
        continue;
      }
      break;
    }
  }
  return streak;
}

export class DatabaseStorage implements IStorage {
  // Habits
  getHabits(): Habit[] {
    return db.select().from(habits).orderBy(habits.id).all();
  }

  createHabit(h: InsertHabit): Habit {
    return db.insert(habits).values(h).returning().get();
  }

  deleteHabit(id: number): void {
    db.delete(habitCompletions).where(eq(habitCompletions.habitId, id)).run();
    db.delete(habits).where(eq(habits.id, id)).run();
  }

  toggleHabitToday(id: number, date: string): { completed: boolean; streak: number } {
    const existing = db
      .select()
      .from(habitCompletions)
      .where(and(eq(habitCompletions.habitId, id), eq(habitCompletions.date, date)))
      .get();
    let completed: boolean;
    if (existing) {
      db.delete(habitCompletions).where(eq(habitCompletions.id, existing.id)).run();
      completed = false;
    } else {
      db.insert(habitCompletions).values({ habitId: id, date }).run();
      completed = true;
    }
    const streak = computeStreak(id, date);
    db.update(habits).set({ streak }).where(eq(habits.id, id)).run();
    return { completed, streak };
  }

  getCompletionsForRange(startDate: string, endDate: string): HabitCompletion[] {
    return db
      .select()
      .from(habitCompletions)
      .where(
        and(
          sql`${habitCompletions.date} >= ${startDate}`,
          sql`${habitCompletions.date} <= ${endDate}`
        )
      )
      .all();
  }

  // Goals
  getGoals(): Goal[] {
    return db.select().from(goals).orderBy(goals.id).all();
  }

  updateGoal(id: number, patch: Partial<InsertGoal>): Goal | undefined {
    if (Object.keys(patch).length === 0) {
      return db.select().from(goals).where(eq(goals.id, id)).get();
    }
    return db.update(goals).set(patch).where(eq(goals.id, id)).returning().get();
  }

  // Tasks
  getTasks(mode: string): Task[] {
    return db.select().from(tasks).where(eq(tasks.mode, mode)).orderBy(tasks.id).all();
  }

  replaceTasks(mode: string, items: InsertTask[]): Task[] {
    db.delete(tasks).where(eq(tasks.mode, mode)).run();
    for (const t of items) {
      db.insert(tasks).values({ ...t, mode }).run();
    }
    return this.getTasks(mode);
  }

  toggleTask(id: number): Task | undefined {
    const existing = db.select().from(tasks).where(eq(tasks.id, id)).get();
    if (!existing) return undefined;
    return db
      .update(tasks)
      .set({ completed: !existing.completed })
      .where(eq(tasks.id, id))
      .returning()
      .get();
  }
}

export const storage = new DatabaseStorage();

// ---------- Seeding ----------
export function seedIfEmpty() {
  const existingHabits = db.select().from(habits).all();
  if (existingHabits.length === 0) {
    const sampleHabits: InsertHabit[] = [
      { name: "Morning workout", icon: "Dumbbell" },
      { name: "Read 30 min", icon: "BookOpen" },
      { name: "Drink 2L water", icon: "Droplets" },
      { name: "Code practice", icon: "Code2" },
      { name: "Meditate", icon: "Brain" },
    ];
    for (const h of sampleHabits) db.insert(habits).values(h).run();

    // Seed a realistic scatter of completions across the past 7 days for streaks
    const allHabits = db.select().from(habits).all();
    const today = new Date("2026-04-20T00:00:00");
    const patterns: Record<string, number[]> = {
      // indexed by habit name, list of "days ago" that were completed (0 = today)
      "Morning workout": [1, 2, 4, 5, 6],
      "Read 30 min": [1, 2, 3, 5, 6],
      "Drink 2L water": [1, 2, 3, 4, 5, 6],
      "Code practice": [1, 3, 4, 6],
      "Meditate": [2, 3, 5, 6],
    };
    for (const h of allHabits) {
      const days = patterns[h.name] ?? [];
      for (const d of days) {
        const dt = new Date(today);
        dt.setDate(dt.getDate() - d);
        const iso = dt.toISOString().slice(0, 10);
        db.insert(habitCompletions).values({ habitId: h.id, date: iso }).run();
      }
      // compute streak (from today=2026-04-20)
      const streak = computeStreak(h.id, "2026-04-20");
      db.update(habits).set({ streak }).where(eq(habits.id, h.id)).run();
    }
  }

  const existingGoals = db.select().from(goals).all();
  if (existingGoals.length === 0) {
    const seed: InsertGoal[] = [
      // Fitness
      { category: "fitness", key: "workouts_week", label: "Workouts this week", unit: "sessions", current: 2, target: 4 },
      { category: "fitness", key: "steps_today", label: "Daily steps", unit: "steps", current: 6420, target: 10000 },
      // Finance
      { category: "finance", key: "savings_month", label: "Monthly savings", unit: "$", current: 1200, target: 2000 },
      { category: "finance", key: "spending_month", label: "Spending this month", unit: "$", current: 850, target: 1500 },
      // Learning
      { category: "learning", key: "study_hours_week", label: "Study hours this week", unit: "hrs", current: 9, target: 15 },
      { category: "learning", key: "os_course", label: "Operating Systems course", unit: "%", current: 62, target: 100 },
    ];
    for (const g of seed) db.insert(goals).values(g).run();
  }
}
