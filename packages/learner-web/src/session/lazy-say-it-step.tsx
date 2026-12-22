"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { type SessionSayIt } from "./session-say-it";

const importSessionSayIt = createSharedImport<{ SessionSayIt: typeof SessionSayIt }>();

function loadSessionSayIt() {
  return importSessionSayIt(() => import("./session-say-it"));
}

/** Most blocks have no say-it, so its player loads only for a block that holds one. */
export const LazySessionSayIt = dynamic(() => loadSessionSayIt().then((mod) => mod.SessionSayIt));

export function SayItStepPreload({ holdsSayIt }: { holdsSayIt: boolean }) {
  useEffect(() => {
    if (holdsSayIt) {
      void loadSessionSayIt().catch(() => null);
    }
  }, [holdsSayIt]);

  return null;
}
