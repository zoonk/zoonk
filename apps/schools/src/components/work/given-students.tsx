"use client";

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
          <span className="sr-only">{t("Done")}</span>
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

/** Everyone it's for, in the class's own order. Who hasn't done it is only the row with nothing in it. */
export function GivenStudents({
  given: { id, mayHandInFor, students },
  hrefOf,
}: {
  given: NamedAssignment;
  hrefOf: (personId: string) => string;
}) {
  const t = useExtracted();

  return (
    <ListGroup aria-label={t("Students")}>
      {students.map(({ enrollmentId, name, personId, right, state, wasAway, wrong }) => (
        <div className="flex items-center gap-3" key={enrollmentId}>
          <Face initials={name.initials} />
          <ListRowLink className="min-w-0 flex-1" href={hrefOf(personId)}>
            <ListRowContent className="min-h-13">
              <ListRowTitle>{name.full}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">
              <Tally right={right} wrong={wrong} />
              <StateMark state={state} wasAway={wasAway} />
            </ListRowTrailing>
          </ListRowLink>
          {mayHandInFor && (state === "notYet" || state === "started" || state === "again") && (
            <HandInForStudent assignmentId={id} enrollmentId={enrollmentId} name={name.full} />
          )}
        </div>
      ))}
    </ListGroup>
  );
}
