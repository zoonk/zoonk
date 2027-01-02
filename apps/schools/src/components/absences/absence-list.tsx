"use client";

import { getAbsencePath } from "@/lib/absence-paths";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { ChildFace } from "./child-face";
import { MissingCovers } from "./missing-covers";
import { useAwayWords } from "./use-away-words";

type State = Exclude<WaitingAbsence["state"], "alarm">;

/** What's known, as short as it goes. The rest is a press away. */
function useStateNames(): Record<State, string> {
  const t = useExtracted();

  return {
    later: t({ description: "A child is coming to school now.", message: "On the way" }),
    nobody: t({
      description: "No adult of this child can get a message from the school.",
      message: "Nobody to write to",
    }),
    notAsked: t({
      description:
        "A child wasn't at school on an earlier day, and the school heard too late to ask the family why.",
      message: "Nobody asked the family",
    }),
    opened: t({
      description: "A family opened a message and hasn't answered.",
      message: "Read, no answer",
    }),
    sent: t({ description: "A message left and nobody opened it.", message: "Not opened yet" }),
    toRead: t({
      description: "The family of a child who's away answered in their own words.",
      message: "The family wrote",
    }),
    unreached: t({
      description: "A message about a child who isn't at school reached nobody.",
      message: "Nobody opened it",
    }),
    waiting: t({ description: "A message is about to go out.", message: "Asking the family" }),
  };
}

/** Every child who's away and nobody knows why: the ones nobody can find first, whole, and then the rest. */
export function AbsenceList({
  absences,
  schoolId,
  timeZone,
  today,
}: {
  absences: readonly WaitingAbsence[];
  schoolId: string;
  timeZone: string;
  today: string;
}) {
  const t = useExtracted();
  const names = useStateNames();
  const sayAway = useAwayWords({ timeZone, today });
  const missing = absences.filter(({ state }) => state === "alarm");

  const others = absences.flatMap(({ state, ...absence }) =>
    state === "alarm" ? [] : [{ ...absence, state }],
  );

  if (absences.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          picture={getKindPicture("nothing")}
          title={t({
            description: "Over the day of a school when every child who's away was explained.",
            message: "Everybody’s accounted for",
          })}
        />
      </CoverShelf>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {missing.length > 0 && (
        <MissingCovers absences={missing} schoolId={schoolId} timeZone={timeZone} today={today} />
      )}
      {others.length > 0 && (
        <PictureCards>
          {others.map((absence) => (
            <PictureCard
              art={<ChildFace absence={absence} size="88cqw" />}
              key={absence.absenceId}
              open={{ href: getAbsencePath({ absenceId: absence.absenceId, schoolId }) }}
              title={absence.name}
            >
              {absence.day < today
                ? sayAway(absence)
                : [absence.className, names[absence.state]].filter(Boolean).join(" · ")}
            </PictureCard>
          ))}
        </PictureCards>
      )}
    </div>
  );
}
