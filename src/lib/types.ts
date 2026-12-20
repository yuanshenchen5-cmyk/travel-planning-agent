export type Pace = "relaxed" | "standard" | "intense";

export type TripStatus = "draft" | "saved" | "exported";

export type TripCategory =
  | "景点"
  | "美食"
  | "交通"
  | "住宿"
  | "体验"
  | "休息";

export interface ItineraryItem {
  id: string;
  startTime: string;
  endTime: string;
  placeName: string;
  category: TripCategory;
  notes: string;
  estimatedCost: number;
}

export interface ItineraryDay {
  id: string;
  dayIndex: number;
  date: string;
  title: string;
  summary: string;
  dayBudget: number;
  items: ItineraryItem[];
}

export interface BudgetSlice {
  label: string;
  amount: number;
  hint: string;
}

export interface Trip {
  id: string;
  title: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  travelers: number;
  budget: number;
  preferences: string[];
  pace: Pace;
  status: TripStatus;
  createdAt: string;
  coverGradient: string;
  summary: string;
  days: ItineraryDay[];
  budgetSlices: BudgetSlice[];
  tips: string[];
}

export interface Feedback {
  id: string;
  destination: string;
  score: number;
  comment: string;
  createdAt: string;
  handled: boolean;
}

export const paceLabels: Record<Pace, string> = {
  relaxed: "轻松",
  standard: "均衡",
  intense: "深度",
};

export const statusLabels: Record<TripStatus, string> = {
  draft: "草稿",
  saved: "已保存",
  exported: "已导出",
};
