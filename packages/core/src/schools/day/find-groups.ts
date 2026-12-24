export type LatestAnswer = {
  answeredAt: Date;
  assignmentId: string;
  isRight: boolean;
  personId: string;
  /** The choice they made, by its place in the question as it was given. Null for any other kind of answer. */
  picked: number | null;
  questionKey: string;
  skillId: string;
};

export type StuckGroup = {
  /** The newest answer it comes from. */
  answeredAt: Date;
  /** Set when they all made the same wrong choice. */
  choice: { assignmentId: string; picked: number; questionKey: string } | null;
  personIds: string[];
  skillId: string;
};

/** Two who pick the same wrong option by chance are common in a big class and not in a small one. */
const SMALL_CLASS = 12;

function getLeast(students: number): number {
  return students < SMALL_CLASS ? 2 : 3;
}

function toGroups({
  answers,
  choiceOf,
  keyOf,
  least,
}: {
  answers: readonly LatestAnswer[];
  choiceOf: (answer: LatestAnswer) => StuckGroup["choice"];
  keyOf: (answer: LatestAnswer) => string | null;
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

/**
 * Who needs a hand with the same thing, by two rules. The first: the last time they were asked about a skill
 * they made the same wrong choice as others. The second: they missed the same skill twice in a row. Getting
 * it right since takes a student out of both. The largest group comes first, then the newest.
 */
export function findStuckGroups({
  answers,
  students,
}: {
  /** Each student's last two on each skill. */
  answers: readonly LatestAnswer[];
  students: number;
}): StuckGroup[] {
  const least = getLeast(students);

  const bySkill = [
    ...Map.groupBy(answers, ({ personId, skillId }) => `${personId}:${skillId}`).values(),
  ].map((own) => own.toSorted((a, b) => b.answeredAt.getTime() - a.answeredAt.getTime()));

  const missedLast = bySkill.flatMap(([last]) => (last && !last.isRight ? [last] : []));

  const missedTwice = bySkill.flatMap(([last, before]) =>
    last && before && !last.isRight && !before.isRight ? [last] : [],
  );

  const sameChoice = toGroups({
    answers: missedLast,
    choiceOf: ({ assignmentId, picked, questionKey }) =>
      picked === null ? null : { assignmentId, picked, questionKey },
    keyOf: ({ assignmentId, picked, questionKey }) =>
      picked === null ? null : `${assignmentId}:${questionKey}:${picked}`,
    least,
  });

  const explained = new Set(
    sameChoice.flatMap(({ personIds, skillId }) => personIds.map((id) => `${id}:${skillId}`)),
  );

  const sameSkill = toGroups({
    answers: missedTwice.filter(
      ({ personId, skillId }) => !explained.has(`${personId}:${skillId}`),
    ),
    choiceOf: () => null,
    keyOf: ({ skillId }) => skillId,
    least,
  });

  return [...sameChoice, ...sameSkill].toSorted(
    (a, b) =>
      b.personIds.length - a.personIds.length || b.answeredAt.getTime() - a.answeredAt.getTime(),
  );
}
