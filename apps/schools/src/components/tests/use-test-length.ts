"use client";

import { useExtracted } from "next-intl";

/** How long a test is. One shorter than the official exam it was made from says of how many. */
export function useTestLength() {
  const t = useExtracted();

  return ({ of = 0, questions }: { of?: number; questions: number }) =>
    of > questions
      ? t({
          description:
            "A test shorter than the official exam it copies, such as 30 of 45 questions. {count} is how many it has, {of} how many the real one has.",
          message: "{count, number} of {of, plural, one {# question} other {# questions}}",
          values: { count: questions, of },
        })
      : t({
          description: "[assessment-count] How many questions a test has.",
          id: "testQuestions",
          message: "{count, plural, one {# question} other {# questions}}",
          values: { count: questions },
        });
}
