import "server-only";
import { type TransactionClient, eq, matching, tables } from "@zoonk/db";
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

export type LevelTestPlanning = {
  startingSkill?: "reading" | "listening";
  planningStart: number | null;
  scores: LevelTestScores;
};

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
    ...getLevelTestPlanningStart({
      input,
      isConversational: level === "conversational",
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
 * a level lessons already moved stays where they moved it.
 */
export async function saveLevelTestSkillLevels(
  tx: TransactionClient,
  {
    language,
    planning: { planningStart, scores },
    userId,
  }: { language: string; planning: LevelTestPlanning; userId: string },
) {
  if (planningStart === null) {
    return;
  }

  const levels = listLevelTestLevels(scores);

  if (levels.length > 0) {
    await tx
      .insert(tables.languageSkillLevels)
      .values(
        levels.map(({ score, skill }) => ({ language, score, skill, startScore: score, userId })),
      )
      .onConflictDoNothing();
  }

  for (const { score, skill } of levels) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction uses one Postgres connection.
    await tx
      .update(tables.languageSkillLevels)
      .set({ score, startScore: score })
      .where(
        matching.languageSkillLevels({
          RAW: (row) => eq(row.score, row.startScore),
          language,
          raisedAt: { isNull: true },
          skill,
          userId,
        }),
      );
  }
}
