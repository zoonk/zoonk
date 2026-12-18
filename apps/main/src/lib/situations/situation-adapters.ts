import { sendFromBrowser } from "@/lib/api/browser-api";
import { type SituationWorld, situationWorldSchema } from "@zoonk/core/situations/contract";
import { type SituationAdapters } from "@zoonk/player/lesson/lesson-player-types";
import { type LessonSituations } from "./load-lesson-situations";

async function sent(request: Promise<Response | null>): Promise<boolean> {
  const response = await request;
  return response?.ok ?? false;
}

async function keptWorld(request: Promise<Response | null>): Promise<SituationWorld | null> {
  const response = await request;
  const text = response?.ok ? await response.text() : "";
  return text ? (situationWorldSchema.safeParse(JSON.parse(text)).data ?? null) : null;
}

export function situationAdaptersFor(
  situations: LessonSituations | null,
): SituationAdapters | null {
  if (!situations) {
    return null;
  }

  const goal = `/v1/goals/${encodeURIComponent(situations.goalId)}` as const;

  return {
    keepRun: (body) =>
      keptWorld(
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
      keptWorld(sendFromBrowser({ body, method: "POST", path: `${goal}/worlds/rules` })),
  };
}
