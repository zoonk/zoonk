"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FaceWords } from "../look/face-words";
import { StudentTest } from "./student-test";

type Student = TestPage["students"][number];

/** Why a student has no points to show. Undefined when nothing needs saying. */
function useWhy(way: TestPage["way"]) {
  const t = useExtracted();

  return ({ cameAfter, state, wasAway }: Student) => {
    if (cameAfter) {
      return t({
        description: "Under a student whose test came in after the term's grades closed.",
        message: "Came late",
      });
    }

    if (wasAway) {
      return t({
        description: "A student who wasn't at school the day work was given.",
        message: "Was away",
      });
    }

    return state === "started" && way === "paper"
      ? t({
          description: "Not every page of a student's paper test was read yet.",
          message: "A page left",
        })
      : undefined;
  };
}

/** Everyone in the class's own order, never by score. A press opens what one of them answered. */
export function TestStudents({
  assignmentId,
  isFirst,
  mayChange,
  mayCountLate,
  students,
  way,
}: Pick<TestPage, "isFirst" | "mayChange" | "mayCountLate" | "students" | "way"> & {
  assignmentId: string;
}) {
  const t = useExtracted();
  const sayWhy = useWhy(way);

  const sayScore = ({ score }: Student) =>
    score && !isFirst
      ? t({
          description: "A student's points in a test, of how many there were.",
          message: "{got, number}/{of, number}",
          values: { got: score.got, of: score.of },
        })
      : undefined;

  const [openId, setOpenId] = useState<string | null>(null);
  const open = students.find(({ enrollmentId }) => enrollmentId === openId);

  /** A number says it's in, so only one with none needs the check. */
  const toState = ({ score, state }: Student) => {
    if ((score === null || isFirst) && (state === "done" || score?.waiting === 0)) {
      return "done";
    }

    // On paper it's a page that's left, and its words say so.
    return state === "started" && way !== "paper" ? "underWay" : undefined;
  };

  return (
    <>
      <FaceWall aria-label={t("Students")} className="max-lg:justify-between">
        {students.map((student) => {
          const { enrollmentId, name, personId, score } = student;
          const why = sayWhy(student);

          return (
            <FaceWallPerson
              detail={why ? <FaceWords>{why}</FaceWords> : sayScore(student)}
              dot={
                score && score.waiting > 0
                  ? t({
                      description:
                        "Said by a screen reader after a student's name: their work waits to be read.",
                      message: "to check",
                    })
                  : undefined
              }
              key={enrollmentId}
              label={name.short}
              open={score ? { onClick: () => setOpenId(enrollmentId) } : undefined}
              person={{ id: personId, name: name.full }}
              state={toState(student)}
            />
          );
        })}
      </FaceWall>
      {open && (
        <StudentTest
          assignmentId={assignmentId}
          isFirst={isFirst}
          mayChange={mayChange}
          mayCountLate={mayCountLate}
          onClose={() => setOpenId(null)}
          student={open}
          students={students}
        />
      )}
    </>
  );
}
