"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { type SessionBlockScreen } from "./session-block-screen";

const importBlockScreen = createSharedImport<{ SessionBlockScreen: typeof SessionBlockScreen }>();

function loadBlockScreen() {
  return importBlockScreen(() => import("./session-block-screen"));
}

/** Only a language's blocks hold lesson screens, so their player loads with one of those. */
export const LazySessionBlockScreen = dynamic(() =>
  loadBlockScreen().then((mod) => mod.SessionBlockScreen),
);

export function BlockScreenPreload({ holdsScreens }: { holdsScreens: boolean }) {
  useEffect(() => {
    if (holdsScreens) {
      void loadBlockScreen().catch(() => null);
    }
  }, [holdsScreens]);

  return null;
}
