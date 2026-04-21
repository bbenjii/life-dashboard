import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Habits
export const habits = sqliteTable("habits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("Sparkles"),
  streak: integer("streak").notNull().default(0),
});

export const insertHabitSchema = createInsertSchema(habits).omit({
  id: true,
  streak: true,
});

export type InsertHabit = z.infer<typeof insertHabitSchema>;
export type Habit = typeof habits.$inferSelect;

// Habit completions — one row per habit per day (ISO date string like "2026-04-20")
export const habitCompletions = sqliteTable("habit_completions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  habitId: integer("habit_id").notNull(),
  date: text("date").notNull(),
});

export const insertHabitCompletionSchema = createInsertSchema(habitCompletions).omit({
  id: true,
});

export type InsertHabitCompletion = z.infer<typeof insertHabitCompletionSchema>;
export type HabitCompletion = typeof habitCompletions.$inferSelect;

// Goals — each goal belongs to a category
export const goals = sqliteTable("goals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  category: text("category").notNull(), // fitness | finance | learning
  key: text("key").notNull(), // e.g. "workouts_week", "steps_today"
  label: text("label").notNull(),
  unit: text("unit").notNull().default(""),
  current: integer("current").notNull().default(0),
  target: integer("target").notNull().default(0),
});

export const insertGoalSchema = createInsertSchema(goals).omit({
  id: true,
});

export type InsertGoal = z.infer<typeof insertGoalSchema>;
export type Goal = typeof goals.$inferSelect;

// Tasks — AI-generated
export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull().default("general"), // fitness | finance | learning | general
  duration: integer("duration").notNull().default(30), // minutes
  mode: text("mode").notNull().default("daily"), // daily | weekly
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
});

export const insertTaskSchema = createInsertSchema(tasks).omit({
  id: true,
  completed: true,
});

export type InsertTask = z.infer<typeof insertTaskSchema>;
export type Task = typeof tasks.$inferSelect;
