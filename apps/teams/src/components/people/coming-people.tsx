"use client";

import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { useExtracted } from "next-intl";
import { ListedPeople } from "./listed-people";
import { useStartWords } from "./use-start-words";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];

/** Whoever a list adds. Of a workbook, each of its sheets has its own, since one may be of who left. */
export function ComingPeople({
  isFirst,
  onChange,
  out,
  people,
}: {
  isFirst: boolean;
  onChange: (keys: readonly string[], isOut: boolean) => void;
  out: ReadonlySet<string>;
  people: List["added"];
}) {
  const t = useExtracted();
  const toStart = useStartWords();

  return [...Map.groupBy(people, ({ sheet }) => sheet)].map(([sheet, listed]) => {
    const count = listed.filter(({ row }) => !out.has(String(row))).length;

    const words = isFirst
      ? t("{count, plural, =0 {# people} one {# person} other {# people}}", { count })
      : t({
          description: "[list-will-do] Over the people a new list adds to a company.",
          message: "{count, number} new",
          values: { count },
        });

    return (
      <ListedPeople
        key={sheet}
        onChange={onChange}
        out={out}
        people={listed.map(({ email, firstDay, name, row, teams }) => ({
          facts: [...teams, email, toStart(firstDay)],
          key: String(row),
          name,
        }))}
        title={sheet ? `${sheet} · ${words}` : words}
      />
    );
  });
}
