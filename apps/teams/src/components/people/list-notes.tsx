"use client";

import { useExtracted, useFormatter } from "next-intl";

export const NAMED = 5;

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

/** Why somebody on a scan among the pages isn't there. */
export function PicturePages() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {t({
        description:
          "Some pages of a PDF with a list of people have no text, such as a scan, so nobody on them was read.",
        message: "Some pages are pictures, which we can’t read. Paste the names on them.",
      })}
    </p>
  );
}

export function ListNotes({
  mistyped,
  same,
  unread,
}: {
  mistyped: readonly { email: string; name: string }[];
  same: number;
  unread: { hasColumns: boolean; hasPictures: boolean; words: readonly string[] };
}) {
  const t = useExtracted();
  const toNames = useNames();
  const isUnread = unread.hasColumns || unread.hasPictures;

  if (mistyped.length + unread.words.length + same === 0 && !isUnread) {
    return null;
  }

  return (
    <div className="text-muted-foreground flex flex-col gap-2 text-sm">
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
      {unread.hasPictures && <PicturePages />}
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
