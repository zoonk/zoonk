import { useExtracted } from "next-intl";

/** On the course's own page its name is the page's. */
export function useStillHas() {
  const t = useExtracted();

  return function toWords({
    isOnItsPage = false,
    people,
    title,
  }: {
    isOnItsPage?: boolean;
    people: readonly { name: string }[];
    title: string;
  }): string {
    const [first] = people;
    const count = people.length;

    if (first && count === 1) {
      return isOnItsPage
        ? t({
            description:
              "On a course's page: one person hasn't finished it. {name} is that person.",
            message: "{name} still has it",
            values: { name: first.name },
          })
        : t({
            description:
              "One person hasn't finished a course. {name} is that person and {title} the course.",
            message: "{name} still has “{title}”",
            values: { name: first.name, title },
          });
    }

    return isOnItsPage
      ? t({
          description: "On a course's page: how many people haven't finished it.",
          message: "{count, plural, one {# person still has} other {# people still have}} it",
          values: { count },
        })
      : t({
          description: "How many people haven't finished a course. {title} is the course.",
          message:
            "{count, plural, one {# person still has} other {# people still have}} “{title}”",
          values: { count, title },
        });
  };
}
