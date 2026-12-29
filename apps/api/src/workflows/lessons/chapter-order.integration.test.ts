import { generateLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson";
import { db } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { languageLessonDraft } from "../../../../../packages/core/src/library/language/_test-utils/language-lesson-draft";
import { wakeUntilEnded } from "../_test-utils/wake-until-ended";
import { lessonContentWorkflow } from "./lesson-content-workflow";

vi.mock("@zoonk/ai/tasks/language/language-lesson", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateLanguageLesson: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/language/language-lesson-check", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkLanguageLesson: vi
    .fn()
    .mockResolvedValue({ data: { issues: [] }, provenance: { runId: "review" } }),
}));

vi.mock("@zoonk/ai/tasks/audio/voice-clip-with-model", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  voiceClipWithModel: vi.fn().mockResolvedValue({ reason: "No voice", status: "rejected" }),
}));

vi.mock("@zoonk/ai/tasks/language/language-sentence-orders", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateLanguageSentenceOrders: vi.fn().mockRejectedValue(new Error("No orders")),
}));

const TITLES = ["rent", "lease", "tenant", "landlord"] as const;

/** Each lesson teaches a word of its own, its title. */
function draftOf(title: string) {
  const draft = JSON.stringify(languageLessonDraft());
  return JSON.parse(draft.replaceAll("rent", title)) as ReturnType<typeof languageLessonDraft>;
}

async function unwrittenChapter() {
  await aiOrganizationFixture();
  const chapter = await libraryChapterFixture({ language: "pt", targetLanguage: "en" });

  return Promise.all(
    TITLES.map(async (title, position) => {
      const lesson = await libraryLessonFixture({
        homeChapterId: chapter.id,
        language: "pt",
        level: "intermediate",
        specStatus: "completed",
        targetLanguage: "en",
        title,
      });

      await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position });
      return lesson.id;
    }),
  );
}

function writtenFrom() {
  return vi
    .mocked(generateLanguageLesson)
    .mock.calls.map(([{ chapterWords = [], lessonTitle }]) => [
      lessonTitle,
      TITLES.filter((title) => chapterWords.includes(`the ${title}`)),
    ]);
}

async function startAll(lessonIds: readonly (string | undefined)[], wait?: "learner") {
  const runs = await Promise.all(
    lessonIds.map((lessonId = "") => start(lessonContentWorkflow, [{ lessonId, wait }])),
  );

  await Promise.all(runs.map((run) => wakeUntilEnded(run)));
  return Promise.all(runs.map((run) => run.returnValue));
}

describe("a chapter's language lessons", () => {
  beforeEach(() => {
    vi.mocked(generateLanguageLesson)
      .mockReset()
      .mockImplementation(async ({ lessonTitle }) => taskResult(draftOf(lessonTitle)) as never);
  });

  it("are written one after another from what the ones before taught, and the next one ahead", async () => {
    const [, second, third, fourth] = await unwrittenChapter();

    await expect(startAll([third, second], "learner")).resolves.toMatchObject([
      { status: "ready" },
      { status: "ready" },
    ]);

    await vi.waitFor(
      () =>
        expect(db.query.lessons.findFirst({ where: { id: fourth ?? "" } })).resolves.toMatchObject({
          contentStatus: "completed",
        }),
      { interval: 200, timeout: 20_000 },
    );

    expect(writtenFrom()).toStrictEqual([
      ["rent", []],
      ["lease", ["rent"]],
      ["tenant", ["rent", "lease"]],
      ["landlord", ["rent", "lease", "tenant"]],
    ]);
  }, 40_000);

  it("go on without one that can't be written", async () => {
    const [, second] = await unwrittenChapter();

    vi.mocked(generateLanguageLesson).mockImplementation(async ({ lessonTitle }) => {
      if (lessonTitle === "rent") {
        throw new Error("Model unavailable");
      }

      return taskResult(draftOf(lessonTitle)) as never;
    });

    await expect(startAll([second])).resolves.toMatchObject([{ status: "ready" }]);
    expect(writtenFrom().at(-1)).toStrictEqual(["lease", []]);
  }, 40_000);
});
