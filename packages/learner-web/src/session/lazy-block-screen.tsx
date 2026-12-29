"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { type SessionBlockScreen } from "./session-block-screen";

const importBlockScreen = createSharedImport<{ SessionBlockScreen: typeof SessionBlockScreen }>();

export const LazySessionBlockScreen = dynamic(() =>
  importBlockScreen(() => import("./session-block-screen")).then((mod) => mod.SessionBlockScreen),
);

export function preloadBlockScreen() {
  void importBlockScreen(() => import("./session-block-screen")).catch(() => null);
}
