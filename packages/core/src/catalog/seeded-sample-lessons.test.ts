import { describe, expect, it } from "vitest";
import { listPopularOpenings } from "./sample-lessons";

describe(listPopularOpenings, () => {
  it.each(["en", "pt"])(
    "has a lesson of each kind to offer on a seeded database in %s",
    async (language) => {
      const lessons = await listPopularOpenings(language);

      expect(lessons.map(({ kind }) => kind)).toStrictEqual(["language", "exam", "learn"]);
    },
  );
});
