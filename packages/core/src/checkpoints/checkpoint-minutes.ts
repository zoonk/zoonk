import { CHECKPOINT_MINUTES_PER_QUESTION, MIN_FIGHT_QUESTIONS } from "./checkpoint-rules";

export function getCheckpointMinutes(questions: number): number {
  return Math.round(questions * CHECKPOINT_MINUTES_PER_QUESTION);
}

export type RecordingSet = { itemIds: string[]; skillIds: string[]; whole: boolean };

export function getFightQuestionSkills({
  listeningSkillIds,
  skillIds,
}: {
  listeningSkillIds: ReadonlySet<string>;
  skillIds: readonly string[];
}): { recordings: boolean; skillIds: string[] } {
  const textSkillIds = skillIds.filter((skillId) => !listeningSkillIds.has(skillId));

  return textSkillIds.length > 0
    ? { recordings: false, skillIds: textSkillIds }
    : { recordings: true, skillIds: [...skillIds] };
}

/** Recordings that can be asked whole, in order, until they make a fight, or all of them while they don't. */
export function pickWholeRecordingSets(sets: readonly RecordingSet[]): string[] {
  const whole = sets.filter((set) => set.whole);

  const enough = whole.findIndex(
    (_, index) =>
      whole.slice(0, index + 1).flatMap((set) => set.itemIds).length >= MIN_FIGHT_QUESTIONS,
  );

  return whole.slice(0, enough === -1 ? undefined : enough + 1).flatMap((set) => set.itemIds);
}
