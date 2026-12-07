import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { getTaughtRegion } from "@zoonk/utils/language-regions";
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

export async function findUnitScenario(
  chapterLevelRegion: ScenarioKey,
): Promise<ConversationScenario | null> {
  const saved = await prisma.conversationScenario.findUnique({ where: { chapterLevelRegion } });
  const parsed = conversationScenarioSchema.safeParse(saved?.content);
  return parsed.success ? parsed.data : null;
}
