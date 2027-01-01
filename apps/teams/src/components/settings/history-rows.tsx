"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { type ShownPerson } from "@zoonk/core/teams/people/person-look-contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatMomentDate, useFormatMomentTime } from "@zoonk/learn/_utils/iso-date";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";

type Row = {
  at: Date;
  id: string;
  /** Null for what Zoonk did by itself. */
  person: ShownPerson | null;
  what: string;
  who: string;
};

type Turn = { rows: Row[]; time: string };

const FACE = 36;

/** What somebody did in a minute is one turn: who and when are said once. */
function toTurns(rows: readonly Row[], toTime: (at: Date) => string): Turn[] {
  const turns: Turn[] = [];

  for (const row of rows) {
    const last = turns.at(-1);
    const time = toTime(row.at);

    if (last && last.time === time && last.rows[0]?.who === row.who) {
      last.rows.push(row);
    } else {
      turns.push({ rows: [row], time });
    }
  }

  return turns;
}

function TurnRow({ turn: { rows, time } }: { turn: Turn }) {
  const [first] = rows;

  return (
    first && (
      <li className="flex gap-3 border-b py-4 first:pt-1 last:border-b-0">
        {first.person ? (
          <PersonFace isNamed person={toFacePerson(first.person)} size={FACE} />
        ) : (
          <span
            className="bg-muted grid shrink-0 place-items-center rounded-full"
            style={{ height: FACE, width: FACE }}
          >
            <ZoonkLogo className="size-4" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-muted-foreground flex min-w-0 items-baseline justify-between gap-3 text-xs">
            <span className="min-w-0 wrap-anywhere">{first.who}</span>
            <span className="shrink-0 tabular-nums">{time}</span>
          </p>
          <ul className="flex flex-col gap-3 text-sm font-medium">
            {rows.map(({ id, what }) => (
              <li className="long-words text-pretty wrap-anywhere" key={id}>
                {what}
              </li>
            ))}
          </ul>
        </div>
      </li>
    )
  );
}

export function HistoryRows({ rows }: { rows: Row[] }) {
  const formatDate = useFormatMomentDate();
  const formatTime = useFormatMomentTime();

  return [...Map.groupBy(rows, ({ at }) => formatDate(at))].map(([day, those]) => (
    <PageSection key={day}>
      <PageSectionTitle>{day}</PageSectionTitle>
      <ul>
        {toTurns(those, formatTime).map((turn) => (
          <TurnRow key={turn.rows[0]?.id} turn={turn} />
        ))}
      </ul>
    </PageSection>
  ));
}
