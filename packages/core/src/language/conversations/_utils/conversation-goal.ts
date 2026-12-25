import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type CefrLevel, toCefrLevel } from "@zoonk/utils/cefr";
import { readGoalDetails } from "../../_utils/language-goal";
import { getStartScore } from "../../levels/skill-level-rules";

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

  return toCefrLevel(
    row?.score ?? getStartScore({ details: readGoalDetails(goal), skill: "speaking" }),
  );
}
