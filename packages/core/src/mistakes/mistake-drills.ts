import { type Mistake, type MistakeCause } from "@zoonk/db";
import { type MistakeRule } from "../language/patterns/pattern-contract";

export const MISTAKE_DRILL_KINDS = [
  "noGuessing",
  "readCarefully",
  "reteach",
  "retry",
  "spotTheTrap",
] as const;

export type MistakeDrillKind = (typeof MISTAKE_DRILL_KINDS)[number];

export type DrillLesson = {
  id: string;
  ideas: string[];
  /** The rule the mistake shares with others, taught in place of the lesson's own ideas. */
  rule?: Pick<MistakeRule, "contrast" | "id">;
  title: string;
};

/** What a run remembers it already taught: the rule when the lesson's place shows one. */
export function getIdeasId({ id, rule }: DrillLesson): string {
  return rule?.id ?? id;
}

export type DrillView = { kind: MistakeDrillKind; lesson: DrillLesson | null };

export type MistakeDrill = { itemIds: string[]; kind: MistakeDrillKind; lessonId: string | null };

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

export type PracticeCandidate = Pick<Mistake, "conversationId" | "id" | "skillId">;

/** Keeps the given order (oldest first) with one-per-topic breadth. */
export function selectMistakesToPractice<TMistake extends PracticeCandidate>({
  limit,
  mistakes,
}: {
  limit: number;
  mistakes: readonly TMistake[];
}): TMistake[] {
  const topics = mistakes.map((mistake) => mistake.skillId ?? mistake.conversationId);

  const firstPerTopic = mistakes.filter(
    (_, index) => topics[index] === null || topics.indexOf(topics[index] ?? null) === index,
  );

  const rest = mistakes.filter((mistake) => !firstPerTopic.includes(mistake));

  return [...firstPerTopic, ...rest].slice(0, limit);
}
