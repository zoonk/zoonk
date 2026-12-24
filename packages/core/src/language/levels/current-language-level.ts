import "server-only";
import { type Goal, type TransactionClient, param, preparedRead, prisma } from "@zoonk/db";
import { formatCefrScore } from "@zoonk/utils/cefr";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getStatedLanguageScore, languagePlanningBand } from "../aims/language-aims";
import { readLevelTestDetails } from "../level-test/read-level-test-summary";
import { TAP_ASSESSED_SKILLS, getMeasuredSkillScore } from "./skill-level-rules";

type SkillLevelRow = { score: number; startScore: number };

/**
 * Lessons lift a skill only up to what a test measured or the learner said: doing well in a few
 * lessons doesn't show they know the situations they haven't reached. Untested, only a fall below
 * both the skill's start and this goal's stated level moves it, since every goal in the language
 * shares the skill's row.
 */
function getPlanningScore({
  row,
  start,
  stated,
  tested,
}: {
  row: SkillLevelRow | undefined;
  start: number | null;
  stated: number | null;
  tested: number | null;
}): number[] {
  if (tested === null) {
    return row && stated !== null && row.score < Math.min(row.startScore, stated)
      ? [row.score]
      : [];
  }

  if (!row) {
    return [Math.max(tested, start ?? 0)];
  }

  const lifted = Math.min(row.score, Math.max(tested, stated ?? tested));

  return [start === null ? lifted : Math.max(lifted, start + Math.min(0, row.score - tested))];
}

const readLanguageLevels = preparedRead(
  { language: param.language, userId: param.uuid },
  (values) =>
    prisma.orm.public.LanguageSkillLevel.where({ language: values.language, userId: values.userId })
      .where((level) => level.skill.in([...TAP_ASSESSED_SKILLS]))
      .select("raisedAt", "score", "skill", "startScore")
      .prepared.all(),
);

export async function loadCurrentLanguageLevel(
  goal: Pick<Goal, "details" | "kind" | "targetLanguage" | "userId">,
  { db = prisma, forPlanning = false }: { db?: TransactionClient; forPlanning?: boolean } = {},
): Promise<string | null> {
  if (goal.kind !== "language" || !goal.targetLanguage) {
    return null;
  }

  const rows = await readLanguageLevels({ language: goal.targetLanguage, userId: goal.userId }, db);

  const details = isJsonObject(goal.details) ? goal.details : {};

  const { planningStart } = readLevelTestDetails(goal);

  const start =
    forPlanning && typeof planningStart === "number" ? Math.max(0, planningStart - 1) : null;

  const stated = getStatedLanguageScore(details.level);

  const scores = TAP_ASSESSED_SKILLS.flatMap((skill) => {
    const row = rows.find((candidate) => candidate.skill === skill);
    const tested = getMeasuredSkillScore(details, skill);

    if (forPlanning) {
      return getPlanningScore({ row, start, stated, tested });
    }

    if (row && (tested !== null || row.raisedAt !== null || row.score !== row.startScore)) {
      return [row.score];
    }

    return tested ?? [];
  });

  if (scores.length === 0) {
    return null;
  }

  const weaker = Math.min(...scores);
  return formatCefrScore(start === null ? weaker : languagePlanningBand(weaker));
}

export async function loadGoalLevelDetails(
  goal: Pick<Goal, "details" | "kind" | "targetLanguage" | "userId">,
): Promise<JsonObject> {
  const level = await loadCurrentLanguageLevel(goal);
  return { ...(isJsonObject(goal.details) && goal.details), ...(level && { level }) };
}
