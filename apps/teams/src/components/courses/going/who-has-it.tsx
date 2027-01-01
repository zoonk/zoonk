"use client";

import { useDayWords } from "@/components/given/day";
import { toFacePerson } from "@/components/look/to-face-person";
import { getPersonPath } from "@/lib/lead-paths";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
  const names = toShortNames(who);

  return (
    <FaceWall>
      {who.map((person) => {
        const { doneOn, dueOn, id, state } = person;
        const day = state === "done" ? doneOn : dueOn;

        return (
          <FaceWallPerson
            detail={day && toDay(day)}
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

function useTeamName() {
  const t = useExtracted();

  return (name: string | null) =>
    name ??
    t({
      description: "Beside a bar, like a team's name: whoever at the company is in no team.",
      message: "In no team",
    });
}

/** The ones with most to go. The others are one press away, so the lessons stay near. */
const FIRST_TEAMS = 8;

/** Too many to show as faces, so each team is a bar, and pressing one names its people. */
export function TeamBars({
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
  const t = useExtracted();
  const nameOf = useTeamName();
  const [open, setOpen] = useState<(typeof teams)[number] | null>(null);
  const [isWhole, setIsWhole] = useState(teams.length <= FIRST_TEAMS + 1);

  return (
    <>
      <ul className="flex flex-col">
        {(isWhole ? teams : teams.slice(0, FIRST_TEAMS)).map((team) => (
          <li key={team.id ?? "none"}>
            <button
              className="hover:bg-muted/70 focus-visible:ring-ring/50 -mx-2 flex min-h-14 w-[calc(100%+1rem)] flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-2 py-2 text-start outline-none focus-visible:ring-[3px]"
              onClick={() => setOpen(team)}
              type="button"
            >
              <span className="long-words min-w-0 flex-1 text-sm font-medium wrap-anywhere sm:w-44 sm:flex-none">
                {nameOf(team.name)}
              </span>
              <Meter as="span" className="order-last w-full sm:order-0 sm:w-auto sm:flex-1">
                <MeterFill as="span" className="bg-success" share={team.done / team.people} />
              </Meter>
              <span className="text-muted-foreground font-mono text-xs tabular-nums sm:w-28 sm:text-end">
                {t({
                  description: "Beside a team's bar: how many of its people finished a course.",
                  message: "{done, number} of {people, number}",
                  values: { done: team.done, people: team.people },
                })}
              </span>
              <ChevronRightIcon aria-hidden="true" className="text-faint size-4 shrink-0" />
            </button>
          </li>
        ))}
      </ul>
      {!isWhole && (
        <Button
          className="-mt-6 w-fit"
          edge="start"
          onClick={() => setIsWhole(true)}
          variant="ghost"
        >
          {t({
            description:
              "A button under a few of a company's teams. {count} is how many there are, such as 125.",
            message: "See all {count, number}",
            values: { count: teams.length },
          })}
        </Button>
      )}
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
