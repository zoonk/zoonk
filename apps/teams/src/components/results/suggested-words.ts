import { type Decision } from "@zoonk/core/teams/results/see-home";
import { useExtracted } from "next-intl";

type Suggested = NonNullable<Extract<Decision, { kind: "proposals" }>["one"]>["kind"];

/** Which AI wants something, and what: "Claude suggests a course". */
export function useSuggestedWords() {
  const t = useExtracted();

  return function toWords({
    count,
    kind,
    via,
  }: {
    count: number;
    /** Null for more than one. */
    kind: Suggested | null;
    via: string | null;
  }): string {
    const tool =
      via ??
      t({
        description: "Starts “Your AI suggests a course”, when nobody knows which AI it is.",
        message: "Your AI",
      });

    const words: Record<Suggested, string> = {
      course: t({
        description:
          "{tool} is an AI, such as Claude, that wrote a course for somebody to approve.",
        message: "{tool} suggests a course",
        values: { tool },
      }),
      give: t({
        description:
          "{tool} is an AI, such as Claude, that asks somebody to approve giving people something to learn or do.",
        message: "{tool} suggests what to give people",
        values: { tool },
      }),
      lessons: t({
        description:
          "{tool} is an AI, such as Claude, that changed lessons for somebody to approve.",
        message: "{tool} suggests a change to a course",
        values: { tool },
      }),
      path: t({
        description:
          "{tool} is an AI, such as Claude, that planned a new person's first month for somebody to approve.",
        message: "{tool} suggests a first month",
        values: { tool },
      }),
      reminder: t({
        description:
          "{tool} is an AI, such as Claude, that wrote a message to people for somebody to approve.",
        message: "{tool} suggests a reminder",
        values: { tool },
      }),
      situation: t({
        description:
          "{tool} is an AI, such as Claude, that wrote a conversation to practice for somebody to approve.",
        message: "{tool} suggests a practice",
        values: { tool },
      }),
    };

    return kind
      ? words[kind]
      : t({
          description: "{tool} is an AI, such as Claude, that asks for more than one thing.",
          message: "{tool} suggests {count, plural, one {# thing} other {# things}}",
          values: { count, tool },
        });
  };
}
