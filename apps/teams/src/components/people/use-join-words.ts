import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";

export type Joining = { email: string; id: string; name: string };

/** More than these don't fit beside one press, so their names open first. */
export const MOST_NAMED = 2;

/** Who they are, with the email each logged in with, since they typed the name. */
export function useJoinWords() {
  const t = useExtracted();
  const format = useFormatter();

  return (people: readonly Joining[]): { line?: string; title: string } => {
    const count = people.length;

    return count <= MOST_NAMED
      ? {
          line: format.list(people.map(({ email }) => email)),
          title: t("{count, plural, one {{names} wants to join} other {{names} want to join}}", {
            count,
            names: format.list(people.map(({ name }) => getFirstName(name))),
          }),
        }
      : {
          title: t("{count, plural, one {# person wants to join} other {# people want to join}}", {
            count,
          }),
        };
  };
}
