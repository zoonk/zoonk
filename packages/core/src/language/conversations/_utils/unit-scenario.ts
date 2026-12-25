import "server-only";
import { type Goal, db } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { getTaughtRegion } from "@zoonk/utils/language-regions";
import { z } from "zod";
import { type ConversationScenario, conversationScenarioSchema } from "../conversation-contract";

type ScenarioKey = { chapterId: string; level: CefrLevel; targetRegion: string };

/**
 * The country a goal's calls are set in, when it isn't the one lessons teach. Empty otherwise, so
 * every learner without one of their own shares the language's scenario.
 */
export function getScenarioRegion(goal: Pick<Goal, "targetLanguage" | "targetRegion"> | null) {
  const { targetLanguage, targetRegion } = goal ?? {};

  return targetLanguage && targetRegion && targetRegion !== getTaughtRegion(targetLanguage)
    ? targetRegion
    : "";
}

/**
 * A scenario written with goals, by the release that ran while the open-topic one deployed, counts
 * as missing, so its unit's next call writes it again.
 */
const withoutGoals = z
  .unknown()
  .refine((content) => !hasGoals.safeParse(content).success)
  .pipe(conversationScenarioSchema);

const hasGoals = z.object({ objectives: z.array(z.unknown()).min(1) });

export async function findUnitScenario(
  chapterLevelRegion: ScenarioKey,
): Promise<ConversationScenario | null> {
  const saved = await findSavedScenario(chapterLevelRegion);
  return saved.scenario;
}

export async function findSavedScenario(chapterLevelRegion: ScenarioKey) {
  const saved = await db.query.conversationScenarios.findFirst({
    columns: { content: true, id: true },
    where: { ...chapterLevelRegion },
  });

  const parsed = withoutGoals.safeParse(saved?.content);
  return { previewId: saved?.id ?? null, scenario: parsed.data ?? null };
}
