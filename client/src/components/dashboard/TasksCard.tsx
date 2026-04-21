import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { Task } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw, Sparkles, Check } from "lucide-react";

type Mode = "daily" | "weekly";

const categoryStyle: Record<string, string> = {
  fitness: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  finance: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  learning: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  general: "bg-muted text-muted-foreground border-border",
};

export function TasksCard() {
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("daily");

  const { data: tasks, isLoading } = useQuery<Task[]>({
    queryKey: ["/api/tasks", mode],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/tasks?mode=${mode}`);
      return res.json();
    },
  });

  const generateMut = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/tasks/generate?mode=${mode}`);
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/tasks", mode] });
      // also invalidate hero stats
      qc.invalidateQueries({ queryKey: ["/api/tasks", "daily"] });
    },
  });

  const toggleMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/tasks/${id}/toggle`);
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/tasks", mode] }),
  });

  return (
    <Card className="flex h-full flex-col rounded-2xl border-border/40 p-5 sm:p-6 card-hairline fade-in" data-testid="card-tasks">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">Today&apos;s focus</h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              <Sparkles className="h-2.5 w-2.5" /> generated
            </span>
          </div>
          <p className="text-xs text-muted-foreground">Curated from your goals.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-border/60 p-0.5">
            {(["daily", "weekly"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
                data-testid={`button-mode-${m}`}
              >
                {m}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => generateMut.mutate()}
            disabled={generateMut.isPending}
            data-testid="button-regenerate-tasks"
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${generateMut.isPending ? "animate-spin" : ""}`} />
            Regenerate
          </Button>
        </div>
      </div>

      <ul className="flex flex-1 flex-col gap-2">
        {isLoading && (
          <>
            {[1, 2, 3, 4, 5].map((i) => (
              <li key={i}><Skeleton className="h-12 w-full rounded-xl" /></li>
            ))}
          </>
        )}
        {(tasks ?? []).map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 px-3 py-2.5 transition-all hover:border-border hover:bg-background/80"
            data-testid={`task-${t.id}`}
          >
            <button
              onClick={() => toggleMut.mutate(t.id)}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                t.completed
                  ? "border-primary bg-primary text-primary-foreground habit-pop"
                  : "border-border/80 hover:border-primary/60"
              }`}
              aria-pressed={t.completed}
              data-testid={`button-toggle-task-${t.id}`}
              aria-label={`Toggle ${t.title}`}
            >
              {t.completed && <Check className="h-3 w-3" strokeWidth={3} />}
            </button>
            <span className={`min-w-0 flex-1 truncate text-sm ${t.completed ? "text-muted-foreground line-through" : ""}`} data-testid={`task-title-${t.id}`}>
              {t.title}
            </span>
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${categoryStyle[t.category] ?? categoryStyle.general}`}
            >
              {t.category}
            </span>
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{t.duration}m</span>
          </li>
        ))}
        {tasks && tasks.length === 0 && (
          <li className="rounded-xl border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
            No tasks yet — hit Regenerate.
          </li>
        )}
      </ul>

      <div className="mt-4 text-[10px] uppercase tracking-wider text-muted-foreground/70">
        Powered by Perplexity Sonar
      </div>
    </Card>
  );
}
