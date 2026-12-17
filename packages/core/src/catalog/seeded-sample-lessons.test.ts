import { describe, expect, it } from "vitest";
import { listSampleLessons } from "./sample-lessons";

describe(listSampleLessons, () => {
  it.each(["en", "pt"])(
    "has a lesson of each kind to offer on a seeded database in %s",
    async (language) => {
      const lessons = await listSampleLessons({ language });

      expect(lessons.map(({ kind }) => kind)).toStrictEqual(["language", "exam", "learn"]);
    },
  );
});
