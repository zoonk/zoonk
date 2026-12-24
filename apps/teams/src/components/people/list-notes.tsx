"use client";

import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted, useFormatter } from "next-intl";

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
              description: "[more-people] Ends a list of names that goes on.",
              id: "morePeople",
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
  newTeams,
  same,
  withoutEmail,
}: {
  newTeams: readonly string[];
  same: number;
  withoutEmail: readonly string[];
}) {
  const t = useExtracted();
  const format = useFormatter();
  const toNames = useNames();

  if (newTeams.length + withoutEmail.length + same === 0) {
    return null;
  }

  return (
    <div className="text-muted-foreground flex flex-col gap-2 text-sm">
      {newTeams.length > 0 && (
        <p>
          {t({
            description: "Teams a list of people makes, which the company doesn't have yet.",
            message: "{count, plural, one {New team: {names}} other {New teams: {names}}}",
            values: { count: newTeams.length, names: toNames(newTeams) },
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
