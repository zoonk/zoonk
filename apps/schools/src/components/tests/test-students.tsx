"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FaceWords } from "../look/face-words";
import { StudentTest } from "./student-test";

type Student = TestPage["students"][number];

/** What one of them got, or why nothing of theirs is here. */
function useDetail({ isFirst, way }: Pick<TestPage, "isFirst" | "way">) {
  const t = useExtracted();

  return ({ cameAfter, score, state, wasAway }: Student) => {
    if (cameAfter) {
      return (
        <FaceWords>
          {t({
            description: "Under a student whose test came in after the term's grades closed.",
            message: "Came late",
          })}
        </FaceWords>
      );
    }

    if (wasAway) {
      return (
        <FaceWords>
          {t({
            description: "A student who wasn't at school the day work was given.",
            message: "Was away",
          })}
        </FaceWords>
      );
    }

    if (state === "started" && way === "paper") {
      return (
        <FaceWords>
          {t({
            description: "Not every page of a student's paper test was read yet.",
            message: "A page left",
          })}
        </FaceWords>
      );
    }

    return score && !isFirst
      ? t({
          description: "A student's points in a test, of how many there were.",
          message: "{got, number}/{of, number}",
          values: { got: score.got, of: score.of },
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
  const sayMore = useDetail({ isFirst, way });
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

          return (
            <FaceWallPerson
              detail={sayMore(student)}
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
