"use client";

import { sendFromBrowser } from "@/lib/api/browser-api";
import { type SituationWorld, situationWorldSchema } from "@zoonk/core/situations/contract";
import { WorldScreen } from "@zoonk/learn/worlds/world-screen";
import { useState } from "react";

const HREFS = {
  back: "/today",
  continue: "/today",
  lesson: (lessonId: string) => `/learn/${lessonId}`,
};

export function WorldClient({
  goalId,
  subtitle,
  world: first,
}: {
  goalId: string;
  subtitle: string | null;
  world: SituationWorld;
}) {
  const [world, setWorld] = useState(first);
  const [restarting, setRestarting] = useState(false);

  async function restart() {
    setRestarting(true);

    const response = await sendFromBrowser({
      method: "POST",
      path: `/v1/goals/${encodeURIComponent(goalId)}/worlds/${encodeURIComponent(world.worldId)}/restarts`,
    });

    const next = situationWorldSchema.safeParse(await response?.json().catch(() => null));

    if (next.success) {
      setWorld(next.data);
    }

    setRestarting(false);
  }

  return (
    <WorldScreen
      hrefs={HREFS}
      onRestart={() => void restart()}
      restarting={restarting}
      subtitle={subtitle}
      world={world}
    />
  );
}
