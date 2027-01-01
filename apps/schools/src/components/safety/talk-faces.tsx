"use client";

import { type FacePerson, PersonFace } from "@zoonk/learn/_components/person-face";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { useExtracted } from "next-intl";
import { OwnBuddy } from "../buddy/school-buddy";
import { type OwnStudent } from "../student-app/own-student";
import { HearWords } from "./hear-words";
import { type Talk as TalkView } from "./read-talk";

export type Helper = TalkView["helpers"][number];

/** The line between the two of them while somebody knows, and once they're on their way. */
const KNOWS = 0.45;
const ON_THE_WAY = 1;

export const toFace = ({ name, personId }: Helper): FacePerson => ({ id: personId, name });

/** The adults the school named, for a child who may read none of their names. */
export function PickHelper({
  helpers,
  onPick,
}: {
  helpers: readonly Helper[];
  onPick: (helper: Helper) => void;
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
      {helpers.map((helper) => (
        <li className="bg-muted/70 relative rounded-3xl" key={helper.personId}>
          <button
            className="press focus-visible:ring-ring/50 flex size-full flex-col items-center gap-4 rounded-3xl px-4 py-8 text-center outline-none focus-visible:ring-[3px]"
            onClick={() => onPick(helper)}
            type="button"
          >
            <PersonFace isNamed person={toFace(helper)} size={128} />
            <span className="flex flex-col gap-0.5">
              <span className="text-2xl font-semibold tracking-tight wrap-anywhere">
                {helper.shortName}
              </span>
              {helper.place && (
                <span className="text-muted-foreground text-base">{helper.place}</span>
              )}
            </span>
          </button>
          <HearWords
            className="absolute inset-e-4 top-4"
            words={[helper.shortName, helper.place ?? ""]}
          />
        </li>
      ))}
    </ul>
  );
}

export function OneHelper({
  heard,
  helper,
}: {
  /** What the button under them does, for whoever doesn't read it. */
  heard: string;
  helper: Helper;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <PersonFace isNamed person={toFace(helper)} size={208} />
      <div className="flex flex-col gap-1">
        <PageTitle variant="headline">{helper.shortName}</PageTitle>
        {helper.place && <p className="text-muted-foreground text-lg">{helper.place}</p>}
      </div>
      <HearWords words={[heard, helper.place ?? ""]} />
    </div>
  );
}

/** Whoever knows on one side, the student on the other, and how far one is on the way to the other. */
export function OnTheWay({
  helper,
  isComing,
  student,
}: {
  helper: Helper;
  isComing: boolean;
  student: OwnStudent;
}) {
  const t = useExtracted();

  const words = isComing
    ? t({
        description: "To a student who asked for a person. {name} is an adult at school.",
        message: "{name} is coming",
        values: { name: helper.shortName },
      })
    : t({
        description:
          "To a student who asked for a person. {name} is the adult at school who has heard of it.",
        message: "{name} knows",
        values: { name: helper.shortName },
      });

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-9 text-center">
      <div aria-hidden="true" className="flex w-full items-center justify-center gap-4">
        <PersonFace isNamed person={toFace(helper)} size={136} state="done" />
        <Meter className="h-2.5 max-w-32 min-w-10 flex-1">
          <MeterFill
            className="bg-success transition-[width] duration-700 ease-out motion-reduce:transition-none"
            share={isComing ? ON_THE_WAY : KNOWS}
          />
        </Meter>
        {student.buddy ? (
          <OwnBuddy buddy={student.buddy} className="[--buddy-height:6.5rem]" />
        ) : (
          <PersonFace isNamed person={{ id: student.personId, name: student.name }} size={104} />
        )}
      </div>
      <div className="flex flex-col items-center gap-5" role="status">
        <PageTitle variant="headline">{words}</PageTitle>
        <HearWords words={[words]} />
      </div>
    </div>
  );
}
