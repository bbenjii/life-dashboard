import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { NewsResponse } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowUpRight } from "lucide-react";

type Cat = "tech" | "world" | "business";

function timeAgo(mins: number): string {
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

export function NewsCard() {
  const { data, isLoading } = useQuery<NewsResponse>({ queryKey: ["/api/news"] });
  const [tab, setTab] = useState<Cat>("tech");

  return (
    <Card className="rounded-2xl border-border/40 p-5 sm:p-6 card-hairline fade-in" data-testid="card-news">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">News</h2>
          <p className="text-xs text-muted-foreground">Top headlines, grouped.</p>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Cat)}>
        <TabsList className="bg-muted/50" data-testid="tabs-news">
          <TabsTrigger value="tech" data-testid="tab-tech">Tech</TabsTrigger>
          <TabsTrigger value="world" data-testid="tab-world">World</TabsTrigger>
          <TabsTrigger value="business" data-testid="tab-business">Business</TabsTrigger>
        </TabsList>
        {(["tech", "world", "business"] as Cat[]).map((c) => (
          <TabsContent key={c} value={c} className="mt-4">
            <ul className="flex flex-col gap-1">
              {isLoading && (
                <>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <li key={i}><Skeleton className="h-12 w-full rounded-lg" /></li>
                  ))}
                </>
              )}
              {(data?.[c] ?? []).map((n, idx) => (
                <li key={idx}>
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start gap-2 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50"
                    data-testid={`news-item-${c}-${idx}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium group-hover:text-primary">{n.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="font-medium">{n.source}</span>
                        <span>·</span>
                        <span>{timeAgo(n.minutesAgo)}</span>
                      </div>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </a>
                </li>
              ))}
            </ul>
          </TabsContent>
        ))}
      </Tabs>
    </Card>
  );
}
