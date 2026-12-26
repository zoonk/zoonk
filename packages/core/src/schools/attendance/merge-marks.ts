import { type AttendanceCode } from "./attendance-codes";

export type RollMark = { code: string; enrollmentId: string };

/** What the screen showed before the teacher changed anything. */
export type SeenRoll = { marks: readonly RollMark[]; revision: number };

/** Someone else said something different about the same student since then. Null is "here". */
type Disagreement = { enrollmentId: string; mine: string | null; theirs: string | null };

function byStudent(marks: readonly RollMark[]): Map<string, string> {
  return new Map(marks.map(({ code, enrollmentId }) => [enrollmentId, code]));
}

/** Of two people who both say a child is away, the word of the one who knows why. Null when they say more than that apart. */
export function pickReason({
  codes,
  mine,
  theirs,
}: {
  codes: readonly AttendanceCode[];
  mine: string | null;
  theirs: string | null;
}): string | null {
  const isA = (key: string | null, meaning: AttendanceCode["meaning"]) =>
    codes.some((code) => code.key === key && code.meaning === meaning);

  if (isA(mine, "excused") && isA(theirs, "unexcused")) {
    return mine;
  }

  return isA(theirs, "excused") && isA(mine, "unexcused") ? theirs : null;
}

/**
 * Puts what a teacher did on top of what's saved now. Two people who changed different students both
 * count. Taking it for the first time says something about everyone, so there each difference is asked.
 */
export function mergeMarks({
  codes,
  current,
  expected,
  mine,
  seen,
}: {
  codes: readonly AttendanceCode[];
  current: readonly RollMark[];
  expected: readonly string[];
  mine: readonly RollMark[];
  seen: SeenRoll;
}): { disagreements: Disagreement[]; marks: RollMark[] } {
  const [before, saved, wanted] = [byStudent(seen.marks), byStudent(current), byStudent(mine)];

  const students = expected.map((enrollmentId) => {
    const [was = null, theirs = null, own = null] = [before, saved, wanted].map(
      (marks) => marks.get(enrollmentId) ?? null,
    );

    const iSaid = seen.revision === 0 || own !== was;
    const theySaid = seen.revision === 0 || theirs !== was;
    const bothSaid = iSaid && theySaid && own !== theirs;
    const reason = bothSaid ? pickReason({ codes, mine: own, theirs }) : null;

    return {
      code: reason ?? (iSaid ? own : theirs),
      disagree: bothSaid && reason === null,
      enrollmentId,
      mine: own,
      theirs,
    };
  });

  return {
    disagreements: students
      .filter(({ disagree }) => disagree)
      .map(({ enrollmentId, mine: own, theirs }) => ({ enrollmentId, mine: own, theirs })),
    marks: students.flatMap(({ code, enrollmentId }) => (code ? [{ code, enrollmentId }] : [])),
  };
}
