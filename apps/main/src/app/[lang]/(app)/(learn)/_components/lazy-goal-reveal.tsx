"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { type GoalReveal } from "./goal-reveal";

const importReveal = createSharedImport<{ GoalReveal: typeof GoalReveal }>();

/** Loads only when shown, so the tabs' other states never download the reveal; it still renders on the server. */
export const LazyGoalReveal = dynamic(() =>
  importReveal(() => import("./goal-reveal")).then((mod) => mod.GoalReveal),
);
