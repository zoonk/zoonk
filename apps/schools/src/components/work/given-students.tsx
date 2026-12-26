"use client";

import { getCheckPath, getStudentPath } from "@/lib/school-paths";
import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { MailIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "../class/face";
import { PaceMark } from "../reading/class-reading";
import { HeardInPerson } from "../reading/heard-in-person";
import { HandInForStudent } from "./hand-in-for-student";

type Student = NamedAssignment["students"][number];

/** Right and missed as two short bars, so nobody reads a score. */
function Tally({ right, wrong }: Pick<Student, "right" | "wrong">) {
  const t = useExtracted();
  const all = right + wrong;

  return (
    all > 0 && (
      <>
        <span className="sr-only">
          {t("{right, number} right, {wrong, number} to see again", { right, wrong })}
        </span>
        <span
          aria-hidden="true"
          className="flex h-1.5 w-16 gap-0.5 overflow-hidden rounded-full forced-color-adjust-none sm:w-32"
        >
          {right > 0 && <span className="bg-success rounded-full" style={{ flexGrow: right }} />}
          {wrong > 0 && <span className="bg-warning rounded-full" style={{ flexGrow: wrong }} />}
        </span>
      </>
    )
  );
}

function StateMark({ state, wasAway }: Pick<Student, "state" | "wasAway">) {
  const t = useExtracted();

  if (wasAway) {
    return t({
      description: "A student who wasn't at school the day work was given.",
      message: "Was away",
    });
  }

  switch (state) {
    case "again":
      return (
        <>
          <RotateCcwIcon aria-hidden="true" className="size-4" />
          {t("Another try")}
        </>
      );
    case "done":
      return (
        <>
          <DoneMark />
          <span className="sr-only">
            {t({ description: "A student finished what they were given.", message: "Finished" })}
          </span>
        </>
      );
    case "started":
      return t({
        description: "A student who began the work and hasn't ended it.",
        message: "Started",
      });
    case "toCheck":
      return (
        <>
          <MailIcon aria-hidden="true" className="text-foreground size-4" />
          <span className="sr-only">{t("To check")}</span>
        </>
      );
    case "notYet":
      return null;
    default:
      return state satisfies never;
  }
}

/** Handed in whole, so there's one thing of theirs to open. */
function isHandIn({ kind }: Pick<NamedAssignment, "kind">): boolean {
  return kind === "file" || kind === "writing";
}

/** Opens what they did: their paper, their answers to read, or their own page. */
function getHref({ given, student }: { given: NamedAssignment; student: Student }) {
  const { personId, state } = student;
  const hasPaper = state === "toCheck" || (state === "done" && isHandIn(given));
  return given.mayCheck && hasPaper ? getCheckPath(given.id, personId) : getStudentPath(personId);
}

function StudentRow({
  given,
  reading,
  student,
}: {
  given: NamedAssignment;
  reading: ClassReading | null;
  student: Student;
}) {
  const { enrollmentId, name, right, state, wasAway, wrong } = student;

  const read = reading?.students.find((one) => one.enrollmentId === enrollmentId);

  const content = (
    <>
      <ListRowContent className="min-h-13">
        <ListRowTitle>{name.full}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">
        <Tally right={right} wrong={wrong} />
        {read ? <PaceMark reading={read.reading} /> : <StateMark state={state} wasAway={wasAway} />}
      </ListRowTrailing>
    </>
  );

  const hasNothingIn = state === "notYet" || state === "started" || state === "again";

  // One the device couldn't hear, or that's still to do, can be read to the teacher instead.
  if (given.kind === "readAloud" && given.mayCheck && !read?.reading) {
    return (
      <HeardInPerson
        assignmentId={given.id}
        enrollmentId={enrollmentId}
        isDone={state === "done"}
        name={name.full}
      >
        {content}
      </HeardInPerson>
    );
  }

  return given.mayHandInFor && hasNothingIn ? (
    <HandInForStudent assignmentId={given.id} enrollmentId={enrollmentId} name={name.full}>
      {content}
    </HandInForStudent>
  ) : (
    <ListRowLink className="min-w-0 flex-1" href={getHref({ given, student })}>
      {content}
    </ListRowLink>
  );
}

/** Everyone it's for, in the class's own order. Who hasn't done it is only the row with nothing in it. */
export function GivenStudents({
  given,
  reading = null,
}: {
  given: NamedAssignment;
  reading?: ClassReading | null;
}) {
  const t = useExtracted();

  return (
    <ListGroup aria-label={t("Students")}>
      {given.students.map((student) => (
        <div className="flex items-center gap-3" key={student.enrollmentId}>
          <Face initials={student.name.initials} />
          <StudentRow given={given} reading={reading} student={student} />
        </div>
      ))}
    </ListGroup>
  );
}
