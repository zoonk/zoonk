"use client";

import { getCheckPath, getStudentPath } from "@/lib/school-paths";
import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { FaceWords } from "../look/face-words";
import { HeardInPerson } from "../reading/heard-in-person";
import { HandInForStudent } from "./hand-in-for-student";

type Student = NamedAssignment["students"][number];

/** Handed in whole, so there's one thing of theirs to open. */
function isHandIn({ kind }: Pick<NamedAssignment, "kind">): boolean {
  return kind === "file" || kind === "writing";
}

function hasNothingIn({ state }: Student): boolean {
  return state === "notYet" || state === "started" || state === "again";
}

/** Opens what they did: their paper, their answers to read, or their own page. */
function getHref({ given, student }: { given: NamedAssignment; student: Student }) {
  const { personId, state } = student;
  const hasPaper = state === "toCheck" || (state === "done" && isHandIn(given));
  return given.mayCheck && hasPaper ? getCheckPath(given.id, personId) : getStudentPath(personId);
}

/** What the marks on a face don't say, or how fast somebody read. */
function useDetail(reading: ClassReading | null) {
  const t = useExtracted();
  const format = useFormatter();

  return ({ enrollmentId, state, wasAway }: Student) => {
    const read = reading?.students.find((one) => one.enrollmentId === enrollmentId);

    if (read) {
      return read.reading ? (
        format.number(read.reading.pace)
      ) : (
        <FaceWords>
          {t({
            description:
              "A child read aloud and no number could be given, or they read to a person.",
            message: "No number",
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

    return state === "again" && <FaceWords>{t("Another try")}</FaceWords>;
  };
}

/** Everyone it's for, in the class's own order. Nothing is said of who hasn't done it. */
export function GivenWall({
  given,
  reading = null,
}: {
  given: NamedAssignment;
  reading?: ClassReading | null;
}) {
  const t = useExtracted();
  const sayMore = useDetail(reading);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = given.students.find(({ enrollmentId }) => enrollmentId === openId);
  const isAloud = given.kind === "readAloud";

  const toOpen = (student: Student) => {
    // A text still to read can be read to the teacher instead of a device.
    const canAdd = isAloud ? given.mayCheck : given.mayHandInFor;

    return canAdd && hasNothingIn(student)
      ? { onClick: () => setOpenId(student.enrollmentId) }
      : { href: getHref({ given, student }) };
  };

  const sheet = opened && {
    assignmentId: given.id,
    enrollmentId: opened.enrollmentId,
    onClose: () => setOpenId(null),
  };

  return (
    <>
      <FaceWall aria-label={t("Students")} className="max-lg:justify-between">
        {given.students.map((student) => {
          const { enrollmentId, name, personId, state } = student;

          return (
            <FaceWallPerson
              detail={sayMore(student)}
              dot={
                state === "toCheck"
                  ? t({
                      description:
                        "Said by a screen reader after a student's name: their work waits to be read.",
                      message: "to check",
                    })
                  : undefined
              }
              key={enrollmentId}
              label={name.short}
              open={toOpen(student)}
              person={{ id: personId, name: name.full }}
              state={state === "done" ? "done" : undefined}
            />
          );
        })}
      </FaceWall>
      {sheet &&
        opened &&
        (isAloud ? (
          <HeardInPerson {...sheet} name={opened.name.full} />
        ) : (
          <HandInForStudent {...sheet} name={opened.name.short} />
        ))}
    </>
  );
}
