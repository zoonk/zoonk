import { sendFromBrowser } from "@/lib/api/browser-api";
import { type SituationAdapters } from "@zoonk/player/lesson/lesson-player-types";
import { type LessonSituations } from "./load-lesson-situations";

async function sent(request: Promise<Response | null>): Promise<boolean> {
  const response = await request;
  return response?.ok ?? false;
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
