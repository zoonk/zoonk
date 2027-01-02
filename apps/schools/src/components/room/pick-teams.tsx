"use client";

import { type RoomStudent, splitTeams } from "@/lib/room/room-run";
import { FEWEST_TEAMS, MOST_TEAMS } from "@zoonk/core/schools/room/room-answers";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { Face } from "../class/face";
import { TEAM_BUDDIES, TeamBuddy } from "./race-track";

function TeamRow({
  onMove,
  students,
  team,
}: {
  onMove: (enrollmentId: string) => void;
  students: readonly RoomStudent[];
  team: number;
}) {
  const t = useExtracted();

  return (
    <li
      aria-label={t({
        description: "A table students sit at, by its number.",
        message: "Table number {table, number}",
        values: { table: team + 1 },
      })}
      className="bg-muted/60 flex items-center gap-3 rounded-2xl p-3"
    >
      <TeamBuddy className="h-14 w-auto shrink-0" team={team} />
      <ul className="flex min-h-11 flex-1 flex-wrap gap-1.5">
        {students.map(({ enrollmentId, name }) => (
          <li key={enrollmentId}>
            <button
              aria-label={t("Move {name} to the next table", { name: name.full })}
              className="press bg-background focus-visible:ring-ring/50 flex min-h-9 items-center gap-1.5 rounded-full py-1 ps-1 pe-3 text-sm font-medium outline-none focus-visible:ring-[3px]"
              onClick={() => onMove(enrollmentId)}
              type="button"
            >
              <Face className="size-7 text-[0.625rem]" initials={name.initials} />
              {name.short}
            </button>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Each table with its buddy. A tap on a student takes them to the next one. */
export function PickTeams({
  onChange,
  students,
  teams,
}: {
  onChange: (teams: string[][]) => void;
  students: readonly RoomStudent[];
  teams: string[][];
}) {
  const t = useExtracted();
  const byId = new Map(students.map((student) => [student.enrollmentId, student]));

  const move = (enrollmentId: string, from: number) =>
    onChange(
      teams.map((team, index) =>
        index === (from + 1) % teams.length
          ? [...team, enrollmentId]
          : team.filter((id) => id !== enrollmentId),
      ),
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-medium">
          {t({ description: "Groups of a class in a race.", message: "Who’s at each table" })}
        </h2>
        <div className="flex gap-1">
          {Array.from({ length: MOST_TEAMS - FEWEST_TEAMS + 1 }, (_, index) => {
            const count = index + FEWEST_TEAMS;

            return (
              <Button
                aria-label={t("{count, plural, one {# table} other {# tables}}", { count })}
                aria-pressed={count === teams.length}
                className="size-10 text-base"
                key={count}
                onClick={() =>
                  onChange(
                    splitTeams({
                      count,
                      enrollmentIds: students.map(({ enrollmentId }) => enrollmentId),
                    }),
                  )
                }
                variant={count === teams.length ? "default" : "outline"}
              >
                {count}
              </Button>
            );
          })}
        </div>
      </div>
      <ol className="flex flex-col gap-3">
        {teams.map((team, index) => (
          <TeamRow
            key={TEAM_BUDDIES[index]}
            onMove={(id) => move(id, index)}
            students={team.flatMap((id) => byId.get(id) ?? [])}
            team={index}
          />
        ))}
      </ol>
    </div>
  );
}
