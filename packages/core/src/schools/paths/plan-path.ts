import { type SkillLevel } from "../skills/skill-level";

/** One activity before anybody looked for what it would be made of. */
export type WantedStop = { kind: "lesson" | "practice"; skillId: string };

/** Fewer questions than this say nothing of what somebody learned from a path. */
export const FEWEST_QUESTIONS = 3;

/**
 * What takes a student to a skill. Who needs a hand with it starts on what it's built on, when that needs one too, then
 * has the lesson that teaches it, then practices it. Anybody else only practices it.
 */
export function planStops({
  before,
  goal: { level, skillId },
  needsHand,
}: {
  /** What the skill is built on, in order. */
  before: readonly string[];
  goal: { level: SkillLevel | null; skillId: string };
  /** Everything this student needs a hand with. */
  needsHand: ReadonlySet<string>;
}): WantedStop[] {
  const practice = { kind: "practice" as const, skillId };

  if (level !== "needsHand") {
    return [practice];
  }

  const earlier = before.find((id) => id !== skillId && needsHand.has(id));

  return [
    ...(earlier ? [{ kind: "practice" as const, skillId: earlier }] : []),
    { kind: "lesson", skillId },
    practice,
  ];
}
