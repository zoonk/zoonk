"use client";

import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { AskBlank, AskOwner, AskRow } from "./ask-person";
import { type Pile } from "./use-pile";

type Asked = NonNullable<Pile["asked"]>;

/** The rows of one page nobody could be sure of, one at a time. */
function AskRows({
  doubts,
  pile: { onForget, onRow },
  student,
}: Pick<Asked, "doubts"> & { pile: Pile; student: TestPile["students"][number] | undefined }) {
  // One answered leaves the list, so how many there were is what it opened with.
  const of = useFirstValue(doubts.length);
  const [doubt] = doubts;

  return (
    doubt && (
      <AskRow
        doubt={doubt}
        key={doubt.number}
        onForget={onForget}
        onRow={onRow}
        place={{ current: of - doubts.length + 1, of }}
        student={student}
      />
    )
  );
}

/** What a person has to say about the page just read. Whose it is comes first, since the rest is about somebody. */
export function ScanAsks({ pile, students }: { pile: Pile; students: TestPile["students"] }) {
  const { asked, onBlank, onForget, onLeaveOut, onOwner, unread } = pile;

  if (!asked) {
    return null;
  }

  const { doubts, enrollmentId, isBlank, read } = asked;
  const student = students.find((one) => one.enrollmentId === enrollmentId);

  if (!enrollmentId) {
    return (
      <AskOwner
        nameStrip={read.nameStrip}
        onForget={onForget}
        onOwner={onOwner}
        students={unread}
      />
    );
  }

  return isBlank ? (
    <AskBlank onBlank={onBlank} onLeaveOut={onLeaveOut} student={student} />
  ) : (
    <AskRows doubts={doubts} key={`${read.sheet}:${read.page}`} pile={pile} student={student} />
  );
}
