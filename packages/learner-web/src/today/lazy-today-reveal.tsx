"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { type TodayReveal } from "./today-reveal";

const importReveal = createSharedImport<{ TodayReveal: typeof TodayReveal }>();

/** Loads only when shown, so Today's other states never download the reveal; it still renders on the server. */
export const LazyTodayReveal = dynamic(() =>
  importReveal(() => import("./today-reveal")).then((mod) => mod.TodayReveal),
);
