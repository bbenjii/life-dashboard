import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { HabitView, CalendarResponse, Task } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { CalendarDays, ListChecks, Flame } from "lucide-react";

// The app's "today" is fixed as 2026-04-20 (Toronto) to line up with seed data.
const APP_TODAY = new Date("2026-04-20T09:30:00-04:00");

function greeting(): string {
  const hour = APP_TODAY.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function prettyDate(): string {
  return APP_TODAY.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function HeroCard() {
  const habits = useQuery<HabitView[]>({ queryKey: ["/api/habits"] });
  const tasks = useQuery<Task[]>({
    queryKey: ["/api/tasks", "daily"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/tasks?mode=daily");
      return res.json();
    },
  });
  const cal = useQuery<CalendarResponse>({ queryKey: ["/api/calendar/events"] });

  // Slight mount animation for the summary pills
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const habitsLeft = (habits.data ?? []).filter((h) => !h.completedToday).length;
  // Use the backend's live "today" for matching calendar events (it's in Toronto time).
  const calToday = cal.data?.today;
  const todayEvents = calToday
    ? (cal.data?.events ?? []).filter((e) => e.date === calToday).length
    : 0;
  const tasksOpen = (tasks.data ?? []).filter((t) => !t.completed).length;

  return (
    <Card
      className="relative overflow-hidden rounded-2xl border-border/40 bg-card p-6 sm:p-8 card-hairline fade-in"
      data-testid="card-hero"
    >
      <div className="hero-glow" aria-hidden />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5" />
            <span data-testid="text-today-date">{prettyDate()}</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-xl" data-testid="text-greeting">
            {greeting()}, Benji.
          </h1>
          <p className="max-w-lg text-sm text-muted-foreground">
            A calm view of what matters today — habits, goals, schedule, and the small steady things that move you forward.
          </p>
        </div>
        <div
          className={`flex flex-wrap items-center gap-2 transition-all duration-500 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
          }`}
          data-testid="hero-stats"
        >
          <SummaryPill icon={<Flame className="h-3.5 w-3.5" />} label={`${habitsLeft} habits left`} testId="stat-habits" />
          <SummaryPill icon={<CalendarDays className="h-3.5 w-3.5" />} label={`${todayEvents} ${todayEvents === 1 ? "event" : "events"}`} testId="stat-meetings" />
          <SummaryPill icon={<ListChecks className="h-3.5 w-3.5" />} label={`${tasksOpen} tasks`} testId="stat-tasks" />
        </div>
      </div>
    </Card>
  );
}

function SummaryPill({ icon, label, testId }: { icon: React.ReactNode; label: string; testId?: string }) {
  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-3 py-1.5 text-xs font-medium text-foreground/90 backdrop-blur"
      data-testid={testId}
    >
      <span className="text-primary">{icon}</span>
      {label}
    </div>
  );
}
