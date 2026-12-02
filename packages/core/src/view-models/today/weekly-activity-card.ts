import { type WeeklyActivity } from "../../sessions/brain-power";

export type TodayWeeklyChallenge = {
  access: "open" | "plusRequired" | "preparing";
  call: boolean;
  date: Date | null;
  kind: "mixed" | "mock";
  /** An unsaved selected challenge stays visible without an intro action until Open persists it. */
  planItemId: string | null;
  questions: number | null;
  timeLimitMinutes: number | null;
  title: string | null;
  weeklyActivity?: WeeklyActivity;
};

export type WeeklyActivityCard = Omit<TodayWeeklyChallenge, "call" | "kind" | "weeklyActivity"> & {
  activity: WeeklyActivity;
};
