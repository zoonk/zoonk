"use client";

import dynamic from "next/dynamic";
import { importToday } from "./today-client-code";

export const LazyTodayClient = dynamic(() =>
  importToday(() => import("./today-client")).then((mod) => mod.TodayClient),
);

export const LazyTodayPreparingClient = dynamic(() =>
  import("./today-preparing-client").then((mod) => mod.TodayPreparingClient),
);

export const LazyReminderGoalNotice = dynamic(() =>
  import("./reminder-goal-notice").then((mod) => mod.ReminderGoalNotice),
);
