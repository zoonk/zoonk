import { type MistakeCause } from "@zoonk/db";

export const MISTAKE_DRILL_KINDS = [
  "noGuessing",
  "readCarefully",
  "reteach",
  "retry",
  "spotTheTrap",
] as const;

export type MistakeDrillKind = (typeof MISTAKE_DRILL_KINDS)[number];

export type DrillLesson = { id: string; ideas: string[]; title: string };

export type DrillView = {
  kind: MistakeDrillKind;
  lesson: DrillLesson | null;
};

export type MistakeDrill = {
  itemIds: string[];
  kind: MistakeDrillKind;
  lessonId: string | null;
};

const DRILL_KINDS: Readonly<Record<MistakeCause, MistakeDrillKind>> = {
  gap: "reteach",
  guess: "noGuessing",
  misread: "readCarefully",
  time: "retry",
  trap: "spotTheTrap",
};

export function getDrillKind(cause: MistakeCause | null): MistakeDrillKind {
  return cause ? DRILL_KINDS[cause] : "retry";
}

export type PracticeCandidate = { id: string; skillId: string | null };

/** Keeps the given order (oldest first) with one-per-skill breadth. */
export function selectMistakesToPractice<TMistake extends PracticeCandidate>({
  limit,
  mistakes,
}: {
  limit: number;
  mistakes: readonly TMistake[];
}): TMistake[] {
  const firstPerSkill = mistakes.filter(
    (mistake, index) =>
      mistake.skillId === null ||
      mistakes.findIndex((other) => other.skillId === mistake.skillId) === index,
  );

  const rest = mistakes.filter((mistake) => !firstPerSkill.includes(mistake));

  return [...firstPerSkill, ...rest].slice(0, limit);
}
