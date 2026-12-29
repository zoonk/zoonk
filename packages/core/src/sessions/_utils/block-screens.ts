import "server-only";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { toReturningStep } from "../../language/words/load-returning-screens";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { showStepOptions } from "../../lesson-player/_utils/shown-step-options";
import { type MistakeLessonReplay } from "../../mistakes/mistake-replay";
import { type BlockPayload, type BlockScreen, readBlockPayload } from "../block-payload";
import { type StudySessionRow, findOwnedStudyBlock } from "./study-session-access";

export type FoundBlockScreen = {
  blockId: string;
  isActive: boolean;
  screen: BlockScreen;
  session: StudySessionRow;
  status: "ready";
  timeZone: string;
  userId: string;
};

/** Requires the learner's own block, and finds its screen by the question or the step it shows. */
export async function findBlockScreen({
  blockId,
  isAsked,
  sessionId,
  timeZone,
}: {
  blockId: string;
  isAsked: (screen: BlockScreen) => boolean;
  sessionId: string;
  timeZone?: string;
}): Promise<FoundBlockScreen | { status: "notFound" | "unauthorized" }> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, session, userId } = owned;
  const screen = readBlockPayload(block).screens?.find((candidate) => isAsked(candidate));

  return screen
    ? {
        blockId,
        isActive: block.status === "active",
        screen,
        session,
        status: "ready",
        timeZone: getAnswerTimeZone({ goal: session.goal, timeZone }),
        userId,
      }
    : { status: "notFound" };
}

/** Each screen as this learner sees it, by the question it takes the place of. */
export async function showBlockScreens({
  blockId,
  payload,
  userId,
}: {
  blockId: string;
  payload: BlockPayload;
  userId: string;
}): Promise<ReadonlyMap<string, MistakeLessonReplay>> {
  const screens = payload.screens ?? [];

  const shown = await inLearnerScript(
    screens.map((screen) => ({
      ...screen.lesson,
      step: showStepOptions({
        lesson: screen.lesson,
        seed: blockId,
        step: toReturningStep({ builds: screen.builds, step: screen.lesson.step }),
      }),
    })),
    { language: screens[0]?.lesson.targetLanguage ?? null, userId },
  );

  return new Map(
    screens.flatMap(({ itemId }, index) => {
      const lesson = shown[index];
      return lesson ? [[itemId, lesson] as const] : [];
    }),
  );
}
