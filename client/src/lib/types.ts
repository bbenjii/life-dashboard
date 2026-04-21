// Client-side view models that match the backend responses.

export type HabitView = {
  id: number;
  name: string;
  icon: string;
  streak: number;
  completedToday: boolean;
  last7: { date: string; done: boolean }[];
};

export type Goal = {
  id: number;
  category: "fitness" | "finance" | "learning" | string;
  key: string;
  label: string;
  unit: string;
  current: number;
  target: number;
};

export type Task = {
  id: number;
  title: string;
  category: "fitness" | "finance" | "learning" | "general" | string;
  duration: number;
  mode: "daily" | "weekly" | string;
  completed: boolean;
};

export type CalendarEvent = {
  id: string | number;
  date: string;
  time: string; // HH:MM or "all-day"
  duration: number;
  title: string;
  type: "meeting" | "class" | "personal" | "exam" | "fitness" | string;
  location?: string | null;
  link?: string | null;
  isAllDay?: boolean;
};

export type CalendarResponse = {
  today: string;
  events: CalendarEvent[];
  source?: "gcal" | "error";
  error?: string;
};

export type WeatherResponse = {
  current: { temperature_2m: number; weather_code: number };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
  };
  _offline?: boolean;
};

export type NewsItem = {
  title: string;
  source: string;
  minutesAgo: number;
  url: string;
};

export type NewsResponse = Record<"tech" | "world" | "business", NewsItem[]>;

export type FinanceAccount = {
  name: string;
  institution: string;
  type: string;
  currency: string;
  balance: number;
  available: number | null;
};

export type FinanceMonth = { month: string; total: number; count: number };
export type FinanceCategory = { category: string; label: string; total: number; count: number };

export type FinanceResponse = {
  source: "plaid" | "error";
  currency: string;
  net: { assets: number; liabilities: number; netTotal: number };
  accounts: FinanceAccount[];
  monthly: FinanceMonth[];
  categoriesThisMonth: FinanceCategory[];
  spendingThisMonth: number;
  incomeThisMonth: number;
  asOf: string;
  error?: string;
};
