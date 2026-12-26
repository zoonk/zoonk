import { type WorkNeed } from "@zoonk/core/teams/work/work-facts";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { useExtracted } from "next-intl";
import { ASKED, useAsked } from "./asked-words";

/** What's left of a course they were given, the conversation in it included, as they'd count it. */
export function useWhatsLeft() {
  const t = useExtracted();
  const toLength = useFormatDuration();
  const asked = useAsked();

  return function toWords({
    lessons,
    minutes,
    waitsFor,
  }: {
    lessons: number;
    minutes: number;
    /** The first of what it waits for, which the conversation always is. */
    waitsFor: WorkNeed | null;
  }): string | null {
    const values = { count: lessons, length: toLength(minutes) };

    if (waitsFor === "practice") {
      return lessons > 0
        ? t({
            description:
              "What a course has left: a conversation to practice, then lessons. {length} is all of it together, such as 17 min.",
            message: "1 conversation, {count, plural, one {# lesson} other {# lessons}}, {length}",
            values,
          })
        : t({
            description:
              "All a course has left, once its lessons are done: a conversation to practice. {length} is how long it takes, such as 5 min.",
            message: "1 conversation left, {length}",
            values: { length: values.length },
          });
    }

    if (lessons > 0) {
      return t({
        description: "What a course takes.",
        message: "{count, plural, one {# lesson} other {# lessons}}, {length}",
        values,
      });
    }

    const need = ASKED.find((one) => one === waitsFor);
    return need ? asked[need].title : null;
  };
}
