"use client";

import dynamic from "next/dynamic";
import { importHome } from "./home-client-code";

export const LazyHomeClient = dynamic(() =>
  importHome(() => import("./home-client")).then((mod) => mod.HomeClient),
);

export const LazyHomePreparingClient = dynamic(() =>
  import("./home-preparing-client").then((mod) => mod.HomePreparingClient),
);

export const LazyReminderGoalNotice = dynamic(() =>
  import("./reminder-goal-notice").then((mod) => mod.ReminderGoalNotice),
);
