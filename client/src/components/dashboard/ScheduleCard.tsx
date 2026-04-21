import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { CalendarResponse, CalendarEvent } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar, MapPin, Clock, ExternalLink, RefreshCw, AlertCircle } from "lucide-react";
import { useState } from "react";

function typeColor(type: string): string {
  switch (type) {
    case "meeting": return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    case "class": return "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30";
    case "exam": return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "fitness": return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "personal": return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    default: return "bg-muted text-muted-foreground border-border";
  }
}

function formatDateLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return "Today";
  const today = new Date(todayIso + "T00:00:00");
  const target = new Date(iso + "T00:00:00");
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 1) return "Tomorrow";
  return target.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

function formatDuration(min: number): string {
  if (min <= 0) return "";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function ScheduleCard() {
  const qc = useQueryClient();
  const { data, isLoading, isFetching } = useQuery<CalendarResponse>({
    queryKey: ["/api/calendar/events"],
    staleTime: 60_000,
  });
  const [refreshing, setRefreshing] = useState(false);

  const events = (data?.events ?? []).slice().sort((a, b) => {
    const keyA = a.date + (a.time === "all-day" ? "00:00" : a.time);
    const keyB = b.date + (b.time === "all-day" ? "00:00" : b.time);
    return keyA.localeCompare(keyB);
  });
  const groups = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    if (!groups.has(e.date)) groups.set(e.date, []);
    groups.get(e.date)!.push(e);
  }

  async function refresh() {
    setRefreshing(true);
    await qc.invalidateQueries({ queryKey: ["/api/calendar/events"] });
    setTimeout(() => setRefreshing(false), 400);
  }

  const isError = data?.source === "error";
  const connected = data?.source === "gcal";

  return (
    <Card className="rounded-2xl border-border/40 p-5 sm:p-6 card-hairline fade-in" data-testid="card-schedule">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">Schedule</h2>
          <div className="mt-0.5 flex items-center gap-1.5">
            {connected && (
              <>
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60"></span>
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                </span>
                <p className="text-xs text-muted-foreground">
                  Synced with Google Calendar · today + 3 days
                </p>
              </>
            )}
            {isError && (
              <p className="flex items-center gap-1 text-xs text-rose-500">
                <AlertCircle className="h-3 w-3" /> Calendar unavailable
              </p>
            )}
            {!connected && !isError && (
              <p className="text-xs text-muted-foreground">Today + next 3 days</p>
            )}
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={refresh}
          disabled={isFetching || refreshing}
          data-testid="button-refresh-calendar"
          className="gap-1.5 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching || refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {isLoading && (
          <>
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </>
        )}
        {data && Array.from(groups.entries()).map(([date, items]) => (
          <div key={date} data-testid={`schedule-group-${date}`}>
            <div className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {formatDateLabel(date, data.today)}
            </div>
            <ul className="flex flex-col gap-2">
              {items.map((e) => {
                const Wrapper: any = e.link ? "a" : "div";
                const wrapperProps = e.link
                  ? { href: e.link, target: "_blank", rel: "noopener noreferrer" }
                  : {};
                return (
                  <li key={String(e.id)} data-testid={`event-${e.id}`}>
                    <Wrapper
                      {...wrapperProps}
                      className="group flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-3 transition-all hover:border-border hover:bg-background/80"
                    >
                      <div className="flex w-14 shrink-0 flex-col items-start">
                        {e.isAllDay ? (
                          <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                            All day
                          </span>
                        ) : (
                          <>
                            <span className="text-sm font-semibold tabular-nums">{e.time}</span>
                            <span className="text-[10px] uppercase text-muted-foreground">
                              {formatDuration(e.duration)}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${typeColor(e.type)}`}
                            data-testid={`event-type-${e.id}`}
                          >
                            {e.type}
                          </span>
                          <span
                            className="truncate text-sm font-medium"
                            data-testid={`event-title-${e.id}`}
                          >
                            {e.title}
                          </span>
                        </div>
                        {e.location && (
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{e.location}</span>
                          </div>
                        )}
                      </div>
                      {e.link && (
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      )}
                    </Wrapper>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {data && events.length === 0 && !isError && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/60 p-8 text-center">
            <Clock className="mb-2 h-5 w-5 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">Nothing scheduled in the next 4 days.</p>
          </div>
        )}
        {data && isError && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-rose-500/40 p-8 text-center">
            <Calendar className="mb-2 h-5 w-5 text-rose-500" />
            <p className="text-xs text-muted-foreground">
              Couldn't reach Google Calendar. Try again in a moment.
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
