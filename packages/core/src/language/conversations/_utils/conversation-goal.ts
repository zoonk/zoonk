import "server-only";
import { type Goal, param, preparedRead, prisma } from "@zoonk/db";
import { type CefrLevel, toCefrLevel } from "@zoonk/utils/cefr";
import { readGoalDetails } from "../../_utils/language-goal";
import { getStartScore } from "../../levels/skill-level-rules";

const readSpeakingScore = preparedRead(
  { targetLanguage: param.language, userId: param.uuid },
  (values) =>
    prisma.orm.public.LanguageSkillLevel.where({
      language: values.targetLanguage,
      skill: "speaking",
      userId: values.userId,
    })
      .select("score")
      .prepared.first(),
);

export async function getSpeakingLevel({
  goal,
  targetLanguage,
  userId,
}: {
  goal: Pick<Goal, "details"> | null;
  targetLanguage: string;
  userId: string;
}): Promise<CefrLevel> {
  const row = await readSpeakingScore({ targetLanguage, userId });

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
