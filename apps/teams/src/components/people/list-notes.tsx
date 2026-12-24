"use client";

import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted, useFormatter } from "next-intl";
import { type List } from "./people-found";

/** As many names as a line holds. */
const NAMED = 5;

/** Some names in a line, and how many more there are. */
export function useNames() {
  const t = useExtracted();
  const format = useFormatter();

  return (names: readonly string[]): string => {
    const more = names.length - NAMED;

    return format.list(
      more > 1
        ? [
            ...names.slice(0, NAMED),
            t({
              description: "Ends a list of names that goes on.",
              message: "{count, number} more",
              values: { count: more },
            }),
          ]
        : names,
    );
  };
}

/** What a list makes that nobody asked for by hand, by name: teams, and people who need another way in. */
export function ListNotes({
  answers,
  list: { newTeams, teamDoubts, withoutEmail },
}: {
  answers: Readonly<Record<string, boolean>>;
  list: List;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const toNames = useNames();
  const joined = new Set(teamDoubts.flatMap(({ id, team }) => (answers[id] ? [team] : [])));
  const made = newTeams.filter((team) => !joined.has(team));

  if (made.length + withoutEmail.length === 0) {
    return null;
  }

  return (
    <div className="text-muted-foreground flex flex-col gap-2 text-sm">
      {made.length > 0 && (
        <p>
          {t({
            description: "Teams a list of people makes, which the company doesn't have yet.",
            message: "{count, plural, one {New team: {names}} other {New teams: {names}}}",
            values: { count: made.length, names: toNames(made) },
          })}
        </p>
      )}
      {withoutEmail.length > 0 && (
        <p>
          {t({
            description: "People of a list who can't be invited by email. {names} is their names.",
            message:
              "{count, plural, one {{names} has no email, and gets in with a link you send to your group chat.} other {{names} have no email, and get in with a link you send to your group chat.}}",
            values: { count: withoutEmail.length, names: toNames(withoutEmail) },
          })}
        </p>
      )}
      {withoutEmail.length > NAMED + 1 && (
        <QuietDisclosure
          label={t({
            description: "Opens every name of the people of a list who have no email.",
            message: "Everyone without an email",
          })}
        >
          <p className="pt-2">{format.list(withoutEmail)}</p>
        </QuietDisclosure>
      )}
    </div>
  );
}
