import "server-only";
import { type Goal, db } from "@zoonk/db";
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
  const row = await db.query.languageSkillLevels.findFirst({
    columns: { score: true },
    where: { language: targetLanguage, skill: "speaking", userId },
  });

  return toSpeakingLevel({ goal, score: row?.score ?? null });
}

function toSpeakingLevel({
  goal,
  score,
}: {
  goal: Pick<Goal, "details"> | null;
  score: number | null;
}): CefrLevel {
  return toCefrLevel(score ?? getStartScore({ details: readGoalDetails(goal), skill: "speaking" }));
}
