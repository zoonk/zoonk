import { db, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { findPlayableStepRows } from "../lesson-player/_utils/lesson-rows";
import { languageBlockFixture, nounLesson } from "../stops/_test-utils/language-block";
import { loadLessonReplays } from "./mistake-replay";

async function taughtIn(language: string, contents: Parameters<typeof nounLesson>[0][]) {
  const { goal, lessons } = await languageBlockFixture({
    contents: contents.map((content) => nounLesson(content)),
    ends: [],
    language,
  });

  const lessonIds = lessons.slice(0, contents.length).map(({ id }) => id);
  return { lessonIds, userId: goal.userId };
}

describe(loadLessonReplays, () => {
  it("keeps each lesson's own words and sounds when it loads several at once", async () => {
    const [portuguese, spanish] = await Promise.all([
      taughtIn("pt", [
        ["rent", "aluguel"],
        ["desk", "armário"],
      ]),
      taughtIn("es", [["rent", "alquiler"]]),
    ]);

    const lessonIds = [...portuguese.lessonIds, ...spanish.lessonIds];

    const links = await db.query.lessonWords.findMany({ where: { lessonId: { in: lessonIds } } });

    await db
      .insert(tables.wordPronunciations)
      .values(
        links.flatMap(({ wordId }) =>
          ["es", "pt"].map((userLanguage) => ({
            pronunciation: `${userLanguage} sound`,
            userLanguage,
            wordId,
          })),
        ),
      );

    const steps = await db.query.steps.findMany({
      columns: { id: true },
      where: { lessonId: { in: lessonIds } },
    });

    const rows = await findPlayableStepRows({
      stepIds: steps.map((step) => step.id),
      userId: portuguese.userId,
    });

    const together = await loadLessonReplays(rows);

    const alone = await Promise.all(
      lessonIds.map((id) => loadLessonReplays(rows.filter((row) => row.lessonId === id))),
    );

    expect(new Set([...together.values()].flat().map((replay) => replay.lessonId))).toStrictEqual(
      new Set(lessonIds),
    );

    expect(together).toStrictEqual(new Map(alone.flatMap((replays) => [...replays])));

    const sounds = JSON.stringify(
      [...together.values()].flat().filter((replay) => replay.language === "es"),
    );

    expect(sounds).toContain("es sound");

    expect(sounds).not.toContain("pt sound");
  });
});
