import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getStartHours } from "../../aims/language-aims";
import {
  type LevelTestScores,
  getLevelTestFloors,
  listLevelTestLevels,
  toLevelLabels,
} from "../level-test-rules";
import { getLevelTestPlanningStart } from "./level-test-planning-start";
import { getLevelTestStart } from "./level-test-start-score";

type PlanningInput = Parameters<typeof getLevelTestFloors>[0];

export type LevelTestPlanning = { planningStart: number | null; scores: LevelTestScores };

export function getLevelTestPlanning({
  input,
  level,
  skipped,
}: {
  input: PlanningInput;
  level: unknown;
  skipped: CefrLevel | undefined;
}): LevelTestPlanning {
  const { firstBand, start } = getLevelTestStart(level);

  return {
    planningStart: getLevelTestPlanningStart({
      input,
      skipped,
      stated: getStartHours(level) === null ? null : (firstBand ?? start),
    }),
    scores: getLevelTestFloors(input),
  };
}

/** Unchanged when the test places no plan. */
export function withLevelTestPlanning(
  details: JsonObject,
  { planningStart, scores }: LevelTestPlanning,
): JsonObject {
  if (planningStart === null) {
    return details;
  }

  const levelTest = isJsonObject(details.levelTest) ? details.levelTest : {};
  const skillLevels = isJsonObject(details.skillLevels) ? details.skillLevels : {};

  return {
    ...details,
    levelTest: { ...levelTest, planningStart },
    skillLevels: { ...skillLevels, ...toLevelLabels(scores) },
  };
}

/**
 * Saves the levels a test measured as the learner's own, which every goal in the language shares;
 * a level lessons already moved stays where they moved it. `keepSaved` leaves every saved level
 * alone, for an older test whose levels a newer one may have replaced.
 */
export async function saveLevelTestSkillLevels(
  tx: TransactionClient,
  {
    keepSaved = false,
    language,
    planning: { planningStart, scores },
    userId,
  }: { keepSaved?: boolean; language: string; planning: LevelTestPlanning; userId: string },
) {
  if (planningStart === null) {
    return;
  }

  const levels = listLevelTestLevels(scores);

  await tx.languageSkillLevel.createMany({
    data: levels.map(({ score, skill }) => ({ language, score, skill, startScore: score, userId })),
    skipDuplicates: true,
  });

  if (keepSaved) {
    return;
  }

  for (const { score, skill } of levels) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction uses one Postgres connection.
    await tx.languageSkillLevel.updateMany({
      data: { score, startScore: score },
      where: {
        language,
        raisedAt: null,
        score: { equals: tx.languageSkillLevel.fields.startScore },
        skill,
        userId,
      },
    });
  }
}
