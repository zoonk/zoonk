"use client";

import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted, useFormatter } from "next-intl";
import { useNames } from "./use-names";

type Unused = {
  columns: readonly string[];
  days: readonly { day: string; name: string }[];
  words: readonly string[];
};

const countUnused = ({ columns, days, words }: Unused) =>
  columns.length + days.length + words.length;

/** More than these are folded, since the list was read and most people go on. */
const FEW_UNUSED = 3;

/** What of the list isn't in the company: a column, a sheet, somebody's name, or a cell that says no day. */
function NotUsed({ columns, days, words }: Unused) {
  const t = useExtracted();
  const format = useFormatter();

  const unused = [
    ...columns,
    ...words,
    ...days.map(({ day, name }) =>
      t({
        description:
          "What a list has as somebody's first day and isn't one, such as February 31. {day} is what was written.",
        message: "{day}, which isn’t a day ({name})",
        values: { day, name },
      }),
    ),
  ];

  if (unused.length === 0) {
    return null;
  }

  return unused.length > FEW_UNUSED ? (
    <QuietDisclosure
      label={t({
        description:
          "Opens what of a company's list of people wasn't used, such as a column of birth dates.",
        message: "{count, number} things on it weren’t used",
        values: { count: unused.length },
      })}
    >
      <ul className="flex flex-col gap-1 pt-2">
        {unused.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </QuietDisclosure>
  ) : (
    <p>
      {t({
        description:
          "What of a list of people we didn't use: a column, a sheet, a name or a day that doesn't exist. {words} is each of them.",
        message: "Not used: {words}",
        values: { words: format.list(unused) },
      })}
    </p>
  );
}

export function ListNotes({
  inTeams,
  leads,
  mistyped,
  same,
  unread,
}: {
  /** Whoever is in more than one, such as somebody on two tabs. */
  inTeams: readonly string[];
  /** Whoever leads a team from now on. */
  leads: readonly { name: string; team: string }[];
  mistyped: readonly { email: string; name: string }[];
  same: number;
  unread: {
    columns: readonly string[];
    days: readonly { day: string; name: string }[];
    hasColumns: boolean;
    words: readonly string[];
  };
}) {
  const t = useExtracted();
  const toNames = useNames();

  const said = inTeams.length + leads.length + mistyped.length + countUnused(unread) + same;

  if (said === 0 && !unread.hasColumns) {
    return null;
  }

  return (
    <div className="text-muted-foreground flex flex-col gap-2 text-sm">
      {inTeams.length > 0 && (
        <p>
          {t({
            description:
              "On a list of people read from a file with a tab for each team, or a line for each team somebody is in. {people} is each name.",
            message: "In more than one team: {people}",
            values: { people: toNames(inTeams) },
          })}
        </p>
      )}
      {leads.length > 0 && (
        <p>
          {t({
            description:
              "On a list of people read from a file that has each person's manager. {people} is each manager with the team they lead from now on, such as “Ana Reis (Support)”.",
            message: "Leading a team: {people}",
            values: { people: toNames(leads.map(({ name, team }) => `${name} (${team})`)) },
          })}
        </p>
      )}
      {mistyped.length > 0 && (
        <p>
          {t({
            description:
              "People of a list whose email has a slip in it. {people} is each name with what was written, such as “Paul Novak (paul@finch)”.",
            message:
              "{count, plural, one {This email is mistyped: {people}. Put it right in your list, or send them a link.} other {These emails are mistyped: {people}. Put them right in your list, or send them a link.}}",
            values: {
              count: mistyped.length,
              people: toNames(mistyped.map(({ email, name }) => `${name} (${email})`)),
            },
          })}
        </p>
      )}
      {unread.hasColumns && (
        <p>
          {t({
            description:
              "A list of people had columns with no name over them that we couldn't read, such as a role.",
            message:
              "Some columns aren’t used. Put a name over each one, such as Name, Email and Team.",
          })}
        </p>
      )}
      <NotUsed {...unread} />
      {same > 0 && (
        <p>
          {t({
            description: "How many people a new list of the company's leaves as they are.",
            message:
              "{count, plural, one {# person stays as they are} other {# people stay as they are}}",
            values: { count: same },
          })}
        </p>
      )}
    </div>
  );
}
