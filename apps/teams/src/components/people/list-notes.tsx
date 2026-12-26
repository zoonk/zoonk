"use client";

import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted, useFormatter } from "next-intl";

const NAMED = 5;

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

export function ListNotes({
  mistyped,
  newTeams,
  same,
  unread,
  withoutEmail,
}: {
  mistyped: readonly { email: string; name: string }[];
  newTeams: readonly string[];
  same: number;
  unread: { hasColumns: boolean; words: readonly string[] };
  withoutEmail: readonly string[];
}) {
  const t = useExtracted();
  const format = useFormatter();
  const toNames = useNames();

  if (
    mistyped.length + newTeams.length + unread.words.length + withoutEmail.length + same === 0 &&
    !unread.hasColumns
  ) {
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
      {unread.words.length > 0 && (
        <p>
          {t({
            description:
              "Words of a list of people that we didn't use, since they aren't a name, an email or a team the company has. {words} is each of them.",
            message: "Not used: {words}",
            values: { words: toNames(unread.words) },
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
