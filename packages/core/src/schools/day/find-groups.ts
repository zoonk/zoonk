export type LatestAnswer = {
  answeredAt: Date;
  assignmentId: string;
  isRight: boolean;
  personId: string;
  /**
   * The choice they made: by its place in the question as it was given, or in a lesson by its words. Null for
   * any other kind of answer.
   */
  picked: number | string | null;
  questionKey: string;
  skillId: string;
};

export type StuckGroup = {
  /** The newest answer it comes from. */
  answeredAt: Date;
  /** Set when they all made the same wrong choice. */
  choice: { assignmentId: string; picked: number | string; questionKey: string } | null;
  personIds: string[];
  skillId: string;
};

/** Two who pick the same wrong option by chance are common in a big class and not in a small one. */
const SMALL_CLASS = 12;

function getLeast(students: number): number {
  return students < SMALL_CLASS ? 2 : 3;
}

function toGroups<Answer extends Need>({
  answers,
  choiceOf,
  keyOf,
  least,
}: {
  answers: readonly Answer[];
  choiceOf: (answer: Answer) => StuckGroup["choice"];
  keyOf: (answer: Answer) => string | null;
  least: number;
}): StuckGroup[] {
  const groups = Map.groupBy(answers, keyOf);
  groups.delete(null);

  return [...groups.values()].flatMap((own) => {
    const personIds = [...new Set(own.map(({ personId }) => personId))];
    const newest = own.toSorted((a, b) => b.answeredAt.getTime() - a.answeredAt.getTime())[0];

    return newest && personIds.length >= least
      ? [
          {
            answeredAt: newest.answeredAt,
            choice: choiceOf(newest),
            personIds,
            skillId: newest.skillId,
          },
        ]
      : [];
  });
}

function byLargest(a: StuckGroup, b: StuckGroup): number {
  return b.personIds.length - a.personIds.length || b.answeredAt.getTime() - a.answeredAt.getTime();
}

/** A sheet asks several things about one skill at once, so the same students are named once for it, by the largest. */
function nameOnce({
  groups,
  least,
}: {
  groups: readonly StuckGroup[];
  least: number;
}): StuckGroup[] {
  const named = new Set<string>();

  return groups.toSorted(byLargest).flatMap((group) => {
    const personIds = group.personIds.filter((id) => !named.has(`${id}:${group.skillId}`));

    if (personIds.length < least) {
      return [];
    }

    for (const id of personIds) {
      named.add(`${id}:${group.skillId}`);
    }

    return [{ ...group, personIds }];
  });
}

/** One student and one skill they need a hand with, by the one rule there is for it. */
export type Need = Pick<LatestAnswer, "answeredAt" | "personId" | "skillId">;

/**
 * Who needs a hand with the same thing, by two rules. The first: the last time they were asked about a skill they
 * made the same wrong choice as others. The second: they all need a hand with it. Getting it right since takes a
 * student out of the first at once. The largest group comes first, then the newest.
 */
export function findStuckGroups({
  latest,
  needs,
  students,
}: {
  /** What each student said the last time they were asked about each skill. */
  latest: readonly LatestAnswer[];
  needs: readonly Need[];
  students: number;
}): StuckGroup[] {
  const least = getLeast(students);

  const sameChoice = nameOnce({
    groups: toGroups({
      answers: latest.filter(({ isRight }) => !isRight),
      choiceOf: ({ assignmentId, picked, questionKey }) =>
        picked === null ? null : { assignmentId, picked, questionKey },
      keyOf: ({ assignmentId, picked, questionKey }) =>
        picked === null ? null : `${assignmentId}:${questionKey}:${picked}`,
      least,
    }),
    least,
  });

  const explained = new Set(
    sameChoice.flatMap(({ personIds, skillId }) => personIds.map((id) => `${id}:${skillId}`)),
  );

  const sameSkill = toGroups({
    answers: needs.filter(({ personId, skillId }) => !explained.has(`${personId}:${skillId}`)),
    choiceOf: () => null,
    keyOf: ({ skillId }) => skillId,
    least,
  });

  return [...sameChoice, ...sameSkill].toSorted(byLargest);
}
