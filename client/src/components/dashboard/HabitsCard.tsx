import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { HabitView } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Check, Plus, Trash2, Flame, X, Sparkles, Dumbbell, BookOpen, Droplets, Code2, Brain } from "lucide-react";

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Sparkles, Dumbbell, BookOpen, Droplets, Code2, Brain,
};

function HabitIcon({ name, className }: { name: string; className?: string }) {
  const Ico = iconMap[name] ?? Sparkles;
  return <Ico className={className} />;
}

export function HabitsCard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: habits, isLoading } = useQuery<HabitView[]>({ queryKey: ["/api/habits"] });
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("Sparkles");

  const toggleMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/habits/${id}/toggle`);
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/habits"] }),
  });

  const addMut = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/habits", { name: newName.trim(), icon: newIcon });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/habits"] });
      setAdding(false);
      setNewName("");
      setNewIcon("Sparkles");
      toast({ title: "Habit added" });
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/habits/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/habits"] }),
  });

  return (
    <Card className="rounded-2xl border-border/40 p-5 sm:p-6 card-hairline fade-in" data-testid="card-habits">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Habits</h2>
          <p className="text-xs text-muted-foreground">Small, daily. Tap to check off.</p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setAdding((v) => !v)}
          data-testid="button-add-habit"
          className="gap-1 text-xs"
        >
          {adding ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {adding ? "Cancel" : "Add"}
        </Button>
      </div>

      {adding && (
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/40 p-3">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New habit name"
            className="h-9"
            data-testid="input-new-habit"
            onKeyDown={(e) => {
              if (e.key === "Enter" && newName.trim()) addMut.mutate();
            }}
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {Object.keys(iconMap).map((name) => {
                const Ico = iconMap[name];
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setNewIcon(name)}
                    className={`rounded-md border p-1.5 transition-colors ${
                      newIcon === name
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/60 text-muted-foreground hover:text-foreground"
                    }`}
                    data-testid={`button-icon-${name}`}
                    aria-label={`Icon ${name}`}
                  >
                    <Ico className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
            <Button
              size="sm"
              disabled={!newName.trim() || addMut.isPending}
              onClick={() => addMut.mutate()}
              data-testid="button-save-habit"
            >
              Save
            </Button>
          </div>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {isLoading && (
          <>
            {[1, 2, 3, 4, 5].map((i) => (
              <li key={i}><Skeleton className="h-14 w-full rounded-xl" /></li>
            ))}
          </>
        )}
        {(habits ?? []).map((h) => (
          <li
            key={h.id}
            className="group relative flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 px-3 py-2.5 transition-all hover:border-border hover:bg-background/80"
            data-testid={`habit-row-${h.id}`}
          >
            <button
              onClick={() => toggleMut.mutate(h.id)}
              className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all ${
                h.completedToday
                  ? "border-primary bg-primary text-primary-foreground habit-pop"
                  : "border-border/80 bg-transparent hover:border-primary/60"
              }`}
              aria-pressed={h.completedToday}
              data-testid={`button-toggle-habit-${h.id}`}
              aria-label={`Toggle ${h.name}`}
            >
              {h.completedToday && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="text-muted-foreground/80">
                <HabitIcon name={h.icon} className="h-3.5 w-3.5" />
              </span>
              <span
                className={`truncate text-sm ${
                  h.completedToday ? "text-muted-foreground line-through" : "text-foreground"
                }`}
                data-testid={`text-habit-name-${h.id}`}
              >
                {h.name}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-500 dark:text-amber-400" data-testid={`text-streak-${h.id}`}>
                <Flame className="h-3 w-3" />
                {h.streak}
              </div>
              <div className="hidden items-center gap-0.5 sm:flex" aria-label="Last 7 days">
                {h.last7.map((d) => (
                  <span
                    key={d.date}
                    title={d.date}
                    className={`h-2 w-2 rounded-sm ${
                      d.done ? "bg-primary" : "bg-border/80"
                    }`}
                  />
                ))}
              </div>
              <button
                onClick={() => deleteMut.mutate(h.id)}
                className="opacity-0 transition-opacity group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                aria-label={`Delete ${h.name}`}
                data-testid={`button-delete-habit-${h.id}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </li>
        ))}
        {habits && habits.length === 0 && (
          <li className="rounded-xl border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
            No habits yet — add one to get started.
          </li>
        )}
      </ul>
    </Card>
  );
}
