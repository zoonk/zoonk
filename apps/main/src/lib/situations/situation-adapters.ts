"use client";

import { sendFromBrowser } from "@/lib/api/browser-api";
import { type SituationAdapters } from "@zoonk/player/lesson/lesson-player-types";

async function sent(request: Promise<Response | null>): Promise<boolean> {
  const response = await request;
  return response?.ok ?? false;
}

/** Where the lesson's situations keep the learner's runs, rules and inputs: their goal, through the API. */
export function situationAdaptersFor(goalId: string): SituationAdapters {
  const goal = `/v1/goals/${encodeURIComponent(goalId)}` as const;

  return {
    keepRun: (body) =>
      sent(
        sendFromBrowser({
          body,
          keepalive: true,
          method: "POST",
          path: `${goal}/worlds/kept-runs`,
        }),
      ),
    saveExploration: (body) =>
      sent(sendFromBrowser({ body, method: "PUT", path: `${goal}/explorations` })),
    saveRule: (body) =>
      sent(sendFromBrowser({ body, method: "POST", path: `${goal}/worlds/rules` })),
  };
}
