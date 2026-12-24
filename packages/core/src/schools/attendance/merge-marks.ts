export type RollMark = { code: string; enrollmentId: string };

/** What the screen showed before the teacher changed anything. */
export type SeenRoll = { marks: readonly RollMark[]; revision: number };

/** Someone else said something different about the same student since then. Null is "here". */
type Disagreement = { enrollmentId: string; mine: string | null; theirs: string | null };

function byStudent(marks: readonly RollMark[]): Map<string, string> {
  return new Map(marks.map(({ code, enrollmentId }) => [enrollmentId, code]));
}

/**
 * Puts what a teacher did on top of what's saved now. Two people who changed different students both
 * count. Taking it for the first time says something about everyone, so there each difference is asked.
 */
export function mergeMarks({
  current,
  expected,
  mine,
  seen,
}: {
  current: readonly RollMark[];
  expected: readonly string[];
  mine: readonly RollMark[];
  seen: SeenRoll;
}): { disagreements: Disagreement[]; marks: RollMark[] } {
  const [before, saved, wanted] = [byStudent(seen.marks), byStudent(current), byStudent(mine)];

  const students = expected.map((enrollmentId) => {
    const [was, theirs, own] = [before, saved, wanted].map(
      (marks) => marks.get(enrollmentId) ?? null,
    );

    const iSaid = seen.revision === 0 || own !== was;
    const theySaid = seen.revision === 0 || theirs !== was;

    return {
      code: (iSaid ? own : theirs) ?? null,
      disagree: iSaid && theySaid && own !== theirs,
      enrollmentId,
      mine: own ?? null,
      theirs: theirs ?? null,
    };
  });

  return {
    disagreements: students
      .filter(({ disagree }) => disagree)
      .map(({ enrollmentId, mine: own, theirs }) => ({ enrollmentId, mine: own, theirs })),
    marks: students.flatMap(({ code, enrollmentId }) => (code ? [{ code, enrollmentId }] : [])),
  };
}
