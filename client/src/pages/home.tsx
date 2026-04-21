import { Header } from "@/components/dashboard/Header";
import { HeroCard } from "@/components/dashboard/HeroCard";
import { HabitsCard } from "@/components/dashboard/HabitsCard";
import { GoalsCard } from "@/components/dashboard/GoalsCard";
import { ScheduleCard } from "@/components/dashboard/ScheduleCard";
import { TasksCard } from "@/components/dashboard/TasksCard";
import { WeatherCard } from "@/components/dashboard/WeatherCard";
import { NewsCard } from "@/components/dashboard/NewsCard";

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
        {/* Grid: 12 columns at lg+, 2 at md, 1 at sm */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-12">
          {/* Hero — full width */}
          <div className="md:col-span-2 lg:col-span-12">
            <HeroCard />
          </div>

          {/* Row 2: Habits (4) | Goals (8) */}
          <div className="lg:col-span-4">
            <HabitsCard />
          </div>
          <div className="lg:col-span-8">
            <GoalsCard />
          </div>

          {/* Row 3: Schedule (6) | Tasks (6) */}
          <div className="lg:col-span-6">
            <ScheduleCard />
          </div>
          <div className="lg:col-span-6">
            <TasksCard />
          </div>

          {/* Row 4: Weather (5) | News (7) */}
          <div className="lg:col-span-5">
            <WeatherCard />
          </div>
          <div className="lg:col-span-7">
            <NewsCard />
          </div>
        </div>

        <footer className="mt-8 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Life Dashboard · Monday, April 20, 2026</span>
          <span>Toronto · America/Toronto</span>
        </footer>
      </main>
    </div>
  );
}
