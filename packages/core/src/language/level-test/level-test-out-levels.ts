export const LEVEL_TEST_OUT_LEVELS = ["B2", "C1", "C2"] as const;

export type LevelTestOutLevel = (typeof LEVEL_TEST_OUT_LEVELS)[number];

export function isLevelTestOutLevel(value: unknown): value is LevelTestOutLevel {
  return LEVEL_TEST_OUT_LEVELS.some((level) => level === value);
}
