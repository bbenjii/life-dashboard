import { useQuery } from "@tanstack/react-query";
import type { WeatherResponse } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Sun, Cloud, CloudRain, CloudSnow, CloudLightning, CloudFog, CloudDrizzle, MapPin } from "lucide-react";

// https://open-meteo.com/en/docs — WMO weather codes
function codeToInfo(code: number): { Icon: any; label: string; color: string } {
  if (code === 0) return { Icon: Sun, label: "Clear", color: "text-amber-500" };
  if ([1, 2, 3].includes(code)) return { Icon: Cloud, label: code === 1 ? "Mostly clear" : code === 2 ? "Partly cloudy" : "Overcast", color: "text-sky-500" };
  if ([45, 48].includes(code)) return { Icon: CloudFog, label: "Fog", color: "text-slate-400" };
  if ([51, 53, 55, 56, 57].includes(code)) return { Icon: CloudDrizzle, label: "Drizzle", color: "text-sky-500" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { Icon: CloudRain, label: "Rain", color: "text-sky-500" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { Icon: CloudSnow, label: "Snow", color: "text-sky-300" };
  if ([95, 96, 99].includes(code)) return { Icon: CloudLightning, label: "Thunder", color: "text-violet-500" };
  return { Icon: Cloud, label: "Clouds", color: "text-sky-500" };
}

function dayName(iso: string, idx: number): string {
  if (idx === 0) return "Today";
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });
}

export function WeatherCard() {
  const { data, isLoading } = useQuery<WeatherResponse>({ queryKey: ["/api/weather"] });

  const current = data?.current;
  const currentInfo = current ? codeToInfo(current.weather_code) : null;
  const CurrentIcon = currentInfo?.Icon ?? Cloud;

  return (
    <Card className="rounded-2xl border-border/40 p-5 sm:p-6 card-hairline fade-in" data-testid="card-weather">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Weather</h2>
          <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3" /> Toronto
          </div>
        </div>
        {data?._offline && (
          <span className="rounded-md border border-border/60 bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">offline sample</span>
        )}
      </div>

      {isLoading || !data ? (
        <>
          <Skeleton className="h-16 w-full rounded-xl" />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-4 rounded-xl border border-border/50 bg-background/40 p-4">
            <CurrentIcon className={`h-10 w-10 ${currentInfo?.color ?? ""}`} />
            <div>
              <div className="text-xl font-semibold tabular-nums" data-testid="text-current-temp">
                {Math.round(current?.temperature_2m ?? 0)}°C
              </div>
              <div className="text-xs text-muted-foreground" data-testid="text-current-condition">{currentInfo?.label}</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {data.daily.time.slice(1, 4).map((iso, i) => {
              const info = codeToInfo(data.daily.weather_code[i + 1]);
              const Ico = info.Icon;
              return (
                <div key={iso} className="flex flex-col items-center rounded-xl border border-border/50 bg-background/40 p-3" data-testid={`forecast-day-${i + 1}`}>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{dayName(iso, i + 1)}</span>
                  <Ico className={`my-1.5 h-6 w-6 ${info.color}`} />
                  <div className="flex items-center gap-1 text-xs tabular-nums">
                    <span className="font-medium">{Math.round(data.daily.temperature_2m_max[i + 1])}°</span>
                    <span className="text-muted-foreground">{Math.round(data.daily.temperature_2m_min[i + 1])}°</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}
