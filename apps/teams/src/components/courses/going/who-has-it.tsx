"use client";

import { useDayWords, useDueWords } from "@/components/given/day";
import { TeamBars, useTeamName } from "@/components/look/team-bars";
import { toFacePerson } from "@/components/look/to-face-person";
import { getPersonPath } from "@/lib/lead-paths";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useState } from "react";
import { EverybodySheet } from "./everybody-sheet";
import { FACE_STATES, type SeenProgress, toShortNames } from "./seen-progress";

export function PeopleFaces({
  company,
  today,
  who,
}: {
  company: string;
  today: Date;
  who: NonNullable<SeenProgress["who"]>;
}) {
  const toDay = useDayWords(today);
  const toDue = useDueWords(today);
  const names = toShortNames(who);

  return (
    <FaceWall>
      {who.map((person) => {
        const { doneOn, dueOn, id, state } = person;
        const day = state === "done" ? doneOn && toDay(doneOn) : dueOn && toDue(dueOn);

        return (
          <FaceWallPerson
            detail={day}
            key={id}
            label={names.get(id)}
            open={{ href: getPersonPath(company, id) }}
            person={toFacePerson(person)}
            state={FACE_STATES[state]}
          />
        );
      })}
    </FaceWall>
  );
}

/** Pressing a team names its people in a sheet, over the course. */
export function ProgressBars({
  company,
  teams,
  today,
  trainingId,
}: {
  company: string;
  teams: NonNullable<SeenProgress["teams"]>;
  today: Date;
  trainingId: string;
}) {
  const nameOf = useTeamName();
  const [open, setOpen] = useState<(typeof teams)[number] | null>(null);

  return (
    <>
      <TeamBars
        teams={teams.map((team) => ({ ...team, open: { onClick: () => setOpen(team) } }))}
      />
      {open && (
        <EverybodySheet
          company={company}
          groupId={open.id}
          onClose={() => setOpen(null)}
          title={nameOf(open.name)}
          today={today}
          trainingId={trainingId}
        />
      )}
    </>
  );
}
