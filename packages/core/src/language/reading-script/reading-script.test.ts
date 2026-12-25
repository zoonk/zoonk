import { db } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { stepOfKind } from "../../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import {
  getLibraryLessonOutline,
  getPlayableLibraryLesson,
} from "../../lesson-player/get-playable-library-lesson";
import { serbianLessonFixture } from "./_test-utils/serbian-lesson";
import { setReadingScript } from "./set-reading-script";

const CYRILLIC = /\p{Script=Cyrillic}/u;

async function readAs({ lessonId, script }: { lessonId: string; script: "Cyrl" | "Latn" }) {
  const user = await userFixture();
  mockSession(user.id);

  const saved = await setReadingScript({ input: { readingScript: script }, language: "sr" });

  expect(saved).toStrictEqual({
    readingScript: { language: "sr", readingScript: script },
    status: "saved",
  });

  const result = await getPlayableLibraryLesson({ lessonId });
  return { lesson: result?.status === "ready" ? result.lesson : null, user };
}

/** What the learner reads: every value but ids, which a learner never sees. */
function readText(value: unknown): string {
  return JSON.stringify(value, (key, item: unknown) => (key === "id" ? undefined : item));
}

function findRomanizations(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => findRomanizations(item));
  }

  if (typeof value !== "object" || value === null) {
    return [];
  }

  return Object.entries(value).flatMap(([key, item]: [string, unknown]) =>
    key === "romanization" || key === "romanizations" ? [item] : findRomanizations(item),
  );
}

describe("reading Serbian in Latin", () => {
  it("serves a Latin reader a lesson with no Cyrillic and no romanization", async () => {
    const { lesson } = await serbianLessonFixture();
    const { lesson: read } = await readAs({ lessonId: lesson.id, script: "Latn" });

    expect(read).not.toBeNull();
    expect(readText({ ...read, scriptChoices: [] })).not.toMatch(CYRILLIC);
    expect(read?.title).toBe("Pozdravi");
    expect(read?.readingScript).toBe("Latn");
    expect(read?.scriptChoices.map((choice) => choice.code)).toStrictEqual(["Cyrl", "Latn"]);
    expect(findRomanizations(read?.steps).filter((value) => value !== null)).toStrictEqual([]);
    expect(JSON.stringify(read?.steps)).toContain("Dobar dan, Ljubljana.");
  });

  it("uses the reader's script for an unwritten lesson outline", async () => {
    const [user, lesson] = await Promise.all([
      userFixture(),
      libraryLessonFixture({
        contentStatus: "pending",
        description: "Practice бити.",
        targetLanguage: "sr",
        title: "Present tense of бити",
      }),
    ]);

    mockSession(user.id);
    await setReadingScript({ input: { readingScript: "Latn" }, language: "sr" });

    const [outline, playable] = await Promise.all([
      getLibraryLessonOutline({ lessonId: lesson.id }),
      getPlayableLibraryLesson({ lessonId: lesson.id }),
    ]);

    const expected = { description: "Practice biti.", title: "Present tense of biti" };

    expect(outline).toMatchObject(expected);
    expect(playable).toMatchObject({ lesson: expected, status: "notGenerated" });

    mockSession(null);

    await expect(getLibraryLessonOutline({ lessonId: lesson.id })).resolves.toMatchObject({
      title: "Present tense of бити",
    });
  });

  it("serves a Cyrillic reader of the same lesson its stored Cyrillic", async () => {
    const { lesson } = await serbianLessonFixture();
    await readAs({ lessonId: lesson.id, script: "Latn" });
    const { lesson: read } = await readAs({ lessonId: lesson.id, script: "Cyrl" });

    expect(read?.title).toBe("Поздрави");
    expect(read?.readingScript).toBe("Cyrl");
    expect(JSON.stringify(read?.steps)).toContain("Добар дан, Љубљана.");
    expect(findRomanizations(read?.steps)).toContain("ljubav");
  });

  it("grades a Latin reader's tiles as the stored Cyrillic and saves them in Cyrillic", async () => {
    const { lesson, steps } = await serbianLessonFixture();
    const { user } = await readAs({ lessonId: lesson.id, script: "Latn" });
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    const fillBlank = stepOfKind(steps, "fillBlank");
    const reading = stepOfKind(steps, "reading");
    const check = { durationMs: 4000, runId: run.id, timeZone: "UTC" };

    const [filled, arranged] = await Promise.all([
      checkLessonStep({
        input: { ...check, answer: { kind: "fillBlank", userAnswers: ["ljubav"] } },
        stepId: fillBlank.id,
      }),
      checkLessonStep({
        input: {
          ...check,
          answer: { arrangedWords: ["Dobar", "dan,", "Ljubljana."], kind: "reading" },
        },
        stepId: reading.id,
      }),
    ]);

    expect(filled).toMatchObject({ result: { feedback: "Ljubav is love.", isCorrect: true } });
    expect(arranged).toMatchObject({ result: { isCorrect: true } });

    const attempts = await db.query.attempts.findMany({
      columns: { answer: true, stepId: true },
      where: { userId: user.id },
    });

    expect(attempts).toContainEqual({
      answer: { kind: "fillBlank", userAnswers: ["љубав"] },
      stepId: fillBlank.id,
    });

    expect(attempts).toContainEqual({
      answer: { arrangedWords: ["Добар", "дан,", "Љубљана."], kind: "reading" },
      stepId: reading.id,
    });
  });

  it("saves the same script again without a change and refuses a language read one way", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const first = await setReadingScript({ input: { readingScript: "Latn" }, language: "sr" });
    const again = await setReadingScript({ input: { readingScript: "Latn" }, language: "sr" });

    expect(again).toStrictEqual(first);

    await expect(
      db.query.learnerLanguages.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ language: "sr", readingScript: "Latn" }]);

    await expect(
      setReadingScript({ input: { readingScript: "Latn" }, language: "ru" }),
    ).resolves.toStrictEqual({ status: "notOffered" });
  });

  it("saves a first choice of Cyrillic, the default, so it stays the learner's", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await setReadingScript({ input: { readingScript: "Cyrl" }, language: "sr" });

    await expect(
      db.query.learnerLanguages.findMany({
        columns: { language: true, readingScript: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ language: "sr", readingScript: "Cyrl" }]);
  });
});
