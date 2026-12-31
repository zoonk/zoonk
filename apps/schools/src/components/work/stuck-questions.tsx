"use client";

import { getShowLessonPath, getSkillPlanPath } from "@/lib/school-paths";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { StudentNames } from "../class/student-names";
import { Pager } from "../look/pager";
import { MissedMost } from "./missed-most";

type Stuck = NamedAssignment["stuck"][number];
type Students = NamedAssignment["students"];

/** One wrong answer with how many gave it. A press says who. */
function Said({
  most,
  said: { personIds, text },
  students,
}: {
  most: number;
  said: Stuck["said"][number];
  students: Students;
}) {
  const t = useExtracted();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <li className="flex flex-col">
      <button
        aria-controls={id}
        aria-expanded={isOpen}
        className="focus-visible:ring-ring/50 hover:bg-foreground/5 -mx-2 grid grid-cols-[minmax(0,1fr)_1.75rem] items-center gap-x-4 gap-y-1.5 rounded-lg px-2 py-2 text-start outline-none focus-visible:ring-[3px] sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_1.75rem]"
        onClick={() => setIsOpen(!isOpen)}
        type="button"
      >
        <span className="leading-snug font-medium wrap-anywhere max-sm:col-span-2">
          {text ??
            t({
              description: "Students who missed a question they answered in words of their own.",
              message: "In their own words",
            })}
        </span>
        <span aria-hidden="true" className="bg-background/70 h-5 overflow-hidden rounded-md">
          <span
            className="bg-foreground/35 block h-full rounded-md"
            style={{ width: `${(personIds.length / most) * 100}%` }}
          />
        </span>
        <span className="text-end text-sm font-medium tabular-nums">{personIds.length}</span>
      </button>
      <div className="pb-1 text-sm" hidden={!isOpen} id={id}>
        <StudentNames students={students.filter(({ personId }) => personIds.includes(personId))} />
      </div>
    </li>
  );
}

/** The questions most of a class got wrong at first, one at a time, with what they said instead. */
export function StuckQuestions({ given }: { given: NamedAssignment }) {
  const t = useExtracted();
  const [at, setAt] = useState(0);
  const { classId, classSubjectId, id, lessonId, mayCheck, mayShow, students, stuck } = given;
  const question = stuck[at];

  if (!question) {
    return null;
  }

  const { said, skillId, text } = question;
  const personIds = said.flatMap((one) => one.personIds);

  return (
    <MissedMost
      actions={
        <>
          {mayCheck && skillId && (
            // oxlint-disable-next-line zoonk/main-action-in-bar -- A cover holds its own button.
            <EnterLink
              href={getSkillPlanPath({ classId, classSubjectId, personIds, skillId })}
              size="lg"
            >
              {t("Teach it again")}
            </EnterLink>
          )}
          {!skillId && mayShow && lessonId && (
            // oxlint-disable-next-line zoonk/main-action-in-bar -- A cover holds its own button.
            <EnterLink
              href={getShowLessonPath({
                classId,
                from: { givenId: id },
                lessonId,
                subjectId: classSubjectId,
              })}
              size="lg"
            >
              {t({
                description: "[button] Goes through a lesson with the whole class, on its wall.",
                message: "Show it to the class",
              })}
            </EnterLink>
          )}
          <Pager
            current={at + 1}
            of={stuck.length}
            open={{ onClick: () => setAt((at + 1) % stuck.length) }}
          />
        </>
      }
      question={text}
    >
      <ul className="flex flex-col">
        {said.map((one) => (
          <Said
            key={one.text}
            most={Math.max(...said.map((other) => other.personIds.length))}
            said={one}
            students={students}
          />
        ))}
      </ul>
    </MissedMost>
  );
}
