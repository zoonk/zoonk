import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { type LevelTestRanges } from "./level-test-contract";

export const LEVEL_TEST_QUESTION_SKILLS = ["reading", "listening"] as const;

function isCefrLevel(value: unknown): value is CefrLevel {
  return CEFR_LEVELS.some((level) => level === value);
}

function isQuestionSkill(value: string): value is keyof LevelTestRanges {
  return LEVEL_TEST_QUESTION_SKILLS.some((skill) => skill === value);
}

/** A saved test result's ranges, or undefined when it has none a reader can trust. */
export function readLevelTestRanges(result: unknown): LevelTestRanges | undefined {
  const ranges = isJsonObject(result) ? result.ranges : null;

  if (!isJsonObject(ranges)) {
    return undefined;
  }

  const read: LevelTestRanges = {};

  for (const [skill, range] of Object.entries(ranges)) {
    if (!isQuestionSkill(skill) || !isJsonObject(range)) {
      return undefined;
    }

    const { high, low } = range;

    if (!isCefrLevel(high) || !isCefrLevel(low)) {
      return undefined;
    }

    read[skill] = { high, low };
  }

  return read;
}
