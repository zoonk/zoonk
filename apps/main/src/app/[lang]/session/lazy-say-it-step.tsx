"use client";

import { type SayItStep } from "@zoonk/player/lesson/say-it-step";
import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { useEffect } from "react";

const importSayItStep = createSharedImport<{ SayItStep: typeof SayItStep }>();

function loadSayItStep() {
  return importSayItStep(() => import("@zoonk/player/lesson/say-it-step"));
}

/** Most blocks have no say-it, so its player loads only for a block that holds one. */
export const LazySayItStep = dynamic(() => loadSayItStep().then((mod) => mod.SayItStep));

export function SayItStepPreload({ holdsSayIt }: { holdsSayIt: boolean }) {
  useEffect(() => {
    if (holdsSayIt) {
      void loadSayItStep().catch(() => null);
    }
  }, [holdsSayIt]);

  return null;
}
