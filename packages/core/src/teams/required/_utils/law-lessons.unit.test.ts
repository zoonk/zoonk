import { describe, expect, it } from "vitest";
import { requirements } from "../../../requirements/requirements";
import { listLawLessons } from "./law-lessons";

describe(listLawLessons, () => {
  it.each(requirements)("$id ends in its questions, and teaches everything before them", (card) => {
    const inEnglish = listLawLessons({ card, language: "en" }).at(-1);

    for (const language of new Set(["en" as const, ...card.languages])) {
      const lessons = listLawLessons({ card, language });
      const last = lessons.at(-1);

      expect(last?.identityKey).toBe(`teams-law:${card.id}:check`);

      expect(lessons.filter(({ identityKey }) => identityKey === last?.identityKey)).toHaveLength(
        1,
      );
      // Each language names it in its own words.
      expect(last?.title === inEnglish?.title).toBe(language === "en");

      const taught = lessons.slice(0, -1).map(({ covers }) => covers);

      const untaught = card.asks.filter(
        ({ by, words }) =>
          by === "lesson" && !taught.some((covers) => covers.includes(words[language] ?? words.en)),
      );

      expect(untaught).toStrictEqual([]);
    }
  });
});
