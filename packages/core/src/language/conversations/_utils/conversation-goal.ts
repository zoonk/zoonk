import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type CefrLevel, toCefrLevel } from "@zoonk/utils/cefr";
import { readGoalDetails } from "../../_utils/language-goal";
import { readLanguageFocus } from "../../aims/language-focus";
import { getStartScore } from "../../levels/skill-level-rules";

export function isConversationGoal(goal: Pick<Goal, "details" | "kind">): boolean {
  return goal.kind === "language" && readLanguageFocus(readGoalDetails(goal)) === "conversation";
}

export async function getSpeakingLevel({
  goal,
  targetLanguage,
  userId,
}: {
  goal: Pick<Goal, "details"> | null;
  targetLanguage: string;
  userId: string;
}): Promise<CefrLevel> {
  const row = await prisma.languageSkillLevel.findUnique({
    select: { score: true },
    where: { userLanguageSkill: { language: targetLanguage, skill: "speaking", userId } },
  });

  return toSpeakingLevel({ goal, score: row?.score ?? null });
}

export function toSpeakingLevel({
  goal,
  score,
}: {
  goal: Pick<Goal, "details"> | null;
  score: number | null;
}): CefrLevel {
  return toCefrLevel(score ?? getStartScore({ details: readGoalDetails(goal), skill: "speaking" }));
}
