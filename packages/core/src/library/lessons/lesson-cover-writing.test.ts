import { randomUUID } from "node:crypto";
import {
  type RawLessonCovers,
  normalizeLessonCovers,
} from "@zoonk/ai/tasks/lessons/_utils/normalize-lesson-covers";
import { generateLessonCovers } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { type GenerationStatus, db, eq, matching, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { useIsolatedBudgetDay } from "../../_test-utils/isolated-budget-day";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "../../entitlements/limits";
import { type ChapterCovers, draftChapterCovers, saveChapterCovers } from "./lesson-cover-writing";
import { loadLessonCovers } from "./lesson-covers";
import { findChaptersOwingCovers, oweLessonCover } from "./owed-covers";

vi.mock("@zoonk/ai/tasks/lessons/lesson-covers", () => ({ generateLessonCovers: vi.fn() }));

const WRITTEN_AT = new Date("2026-01-01T00:00:00Z");

async function iconNamed(name: string, status: GenerationStatus = "completed") {
  await db
    .insert(tables.lessonIcons)
    .values({
      name,
      runId: "test",
      smallUrl: `https://example.test/${name}-96.webp`,
      status,
      styleVersion: 1,
      tags: [],
      url: `https://example.test/${name}-256.webp`,
    })
    .onConflictDoUpdate({ set: { status }, target: tables.lessonIcons.name });
}

function answerWith(pictures: string[][]) {
  vi.mocked(generateLessonCovers).mockImplementation(async (params) => {
    const raw: RawLessonCovers = {
      covers: params.lessons.map((lesson, index) => ({
        lesson: index + 1,
        line: `A scene about ${lesson.title}.`,
        pictures: pictures[index] ?? [],
      })),
      sets: params.lessons.map((lesson, index) => ({
        from: index + 1,
        title: `Set of ${lesson.title}`,
      })),
    };

    return taskResult(normalizeLessonCovers({ ...params, raw }));
  });
}

async function chapterOf(
  titles: string[],
  owner: Pick<Parameters<typeof libraryLessonFixture>[0] & object, "ownerId" | "visibility"> = {},
) {
  const chapter = await libraryChapterFixture({ title: "The sea", ...owner });

  const lessons = await Promise.all(
    titles.map((title) =>
      libraryLessonFixture({
        ...owner,
        contentStatus: "completed",
        homeChapterId: chapter.id,
        title,
        updatedAt: WRITTEN_AT,
      }),
    ),
  );

  await Promise.all(
    lessons.map((lesson, position) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
    ),
  );

  return { chapterId: chapter.id, lessonIds: lessons.map(({ id }) => id) };
}

async function draftOwed(chapterId: string): Promise<ChapterCovers> {
  const covers = await draft(chapterId);

  if (!covers) {
    throw new Error("The chapter owes no cover");
  }

  return covers;
}

function draft(chapterId: string, guestId: string | null = null) {
  return draftChapterCovers({ chapterId, guestId, workflowRunId: randomUUID() });
}

async function write(chapterId: string) {
  const covers = await draft(chapterId);
  return covers && saveChapterCovers(covers);
}

async function readCovers(lessonIds: string[]) {
  const covers = await loadLessonCovers({ lessonIds });

  return lessonIds.map((id) => {
    const cover = covers.get(id);
    return { line: cover?.line, picture: cover?.picture?.url ?? null, setTitle: cover?.setTitle };
  });
}

describe(draftChapterCovers, () => {
  it("shows each lesson's first picture that's drawn and no neighbor has, without a new version of the lesson", async () => {
    await Promise.all([
      iconNamed("anchor"),
      iconNamed("bucket"),
      iconNamed("farm field", "running"),
    ]);

    const { chapterId, lessonIds } = await chapterOf(["Tides", "Currents", "Waves"]);
    answerWith([["farm field", "anchor"], ["bucket"], ["bucket", "farm field"]]);

    await expect(write(chapterId)).resolves.toBe("written");

    await expect(readCovers(lessonIds)).resolves.toStrictEqual([
      {
        line: "A scene about Tides.",
        picture: "https://example.test/anchor-256.webp",
        setTitle: "Set of Tides",
      },
      {
        line: "A scene about Currents.",
        picture: "https://example.test/bucket-256.webp",
        setTitle: "Set of Currents",
      },
      { line: "A scene about Waves.", picture: null, setTitle: "Set of Waves" },
    ]);

    await expect(
      db.$count(
        tables.lessons,
        matching.lessons({ id: { in: lessonIds }, updatedAt: { eq: WRITTEN_AT } }),
      ),
    ).resolves.toBe(3);

    await expect(findChaptersOwingCovers(lessonIds)).resolves.toStrictEqual([]);
    await expect(write(chapterId)).resolves.toBeNull();
    expect(generateLessonCovers).toHaveBeenCalledOnce();
  });

  it("never puts words from a learner's own chapter on a lesson everyone reads", async () => {
    const learner = await userFixture();
    const shared = await chapterOf(["Tides"]);
    const own = await chapterOf(["My boat"], { ownerId: learner.id, visibility: "private" });
    const [sharedLesson = ""] = shared.lessonIds;

    await chapterLessonFixture({ chapterId: own.chapterId, lessonId: sharedLesson, position: 1 });

    answerWith([]);

    await expect(
      findChaptersOwingCovers([...own.lessonIds, sharedLesson]).then((ids) => ids.toSorted()),
    ).resolves.toStrictEqual([own.chapterId, shared.chapterId].toSorted());

    await expect(write(own.chapterId)).resolves.toBe("written");

    await expect(readCovers([...own.lessonIds, sharedLesson])).resolves.toMatchObject([
      { line: "A scene about My boat." },
      { line: "Test library lesson description", setTitle: null },
    ]);

    expect(generateLessonCovers).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ analytics: expect.objectContaining({ contentScope: "personal" }) }),
    );
  });

  it("stops paying for a chapter that keeps failing, until someone changes one of its lessons", async () => {
    const { chapterId, lessonIds } = await chapterOf(["Tides"]);
    vi.mocked(generateLessonCovers).mockRejectedValue(new Error("No cover line"));

    for (let attempt = 0; attempt < 8; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each try counts the ones before it.
      await expect(draft(chapterId)).rejects.toThrow("No cover line");
    }

    await expect(draft(chapterId)).resolves.toBeNull();
    await expect(findChaptersOwingCovers(lessonIds)).resolves.toStrictEqual([]);
    expect(generateLessonCovers).toHaveBeenCalledTimes(8);

    await db.transaction((tx) => oweLessonCover(tx, lessonIds[0] ?? ""));

    await expect(findChaptersOwingCovers(lessonIds)).resolves.toStrictEqual([chapterId]);
  });

  it("drops what it wrote for a lesson that was renamed or changed by staff meanwhile", async () => {
    const { chapterId, lessonIds } = await chapterOf(["Tides", "Currents"]);
    const [tides = "", currents = ""] = lessonIds;
    answerWith([]);

    const covers = await draftOwed(chapterId);

    await db
      .update(tables.lessons)
      .set({ title: "Spring tides" })
      .where(eq(tables.lessons.id, tides));

    await expect(saveChapterCovers(covers)).resolves.toBe("written");

    await expect(readCovers(lessonIds)).resolves.toMatchObject([
      { line: "Test library lesson description" },
      { line: "A scene about Currents." },
    ]);

    const again = await draftOwed(chapterId);
    await db.transaction((tx) => oweLessonCover(tx, currents));

    await expect(saveChapterCovers(again)).resolves.toBe("changed");
    await expect(findChaptersOwingCovers(lessonIds)).resolves.toStrictEqual([chapterId]);
  });

  it("stops paying when a lesson is renamed during every try", async () => {
    const { chapterId, lessonIds } = await chapterOf(["Tides"]);
    answerWith([]);

    for (let attempt = 0; attempt < 8; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each try counts the ones before it.
      const covers = await draftOwed(chapterId);

      // oxlint-disable-next-line no-await-in-loop -- The rename lands before its save.
      await db
        .update(tables.lessons)
        .set({ title: `Tides ${String(attempt)}` })
        .where(eq(tables.lessons.id, lessonIds[0] ?? ""));

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await saveChapterCovers(covers);
    }

    await expect(draft(chapterId)).resolves.toBeNull();
    await expect(findChaptersOwingCovers(lessonIds)).resolves.toStrictEqual([]);
  });

  it("takes a guest's chapter from the day all guests share, and leaves it for later once that's spent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await useIsolatedBudgetDay();

    const [guest, { chapterId }] = await Promise.all([
      signInLearner({ guest: true }),
      chapterOf(["Tides"]),
    ]);

    await db
      .insert(tables.guestSpendDays)
      .values({
        day: getUsagePeriodStarts(new Date()).day,
        spentMicros: GUEST_DAILY_SPEND_BUDGET_MICROS,
      });

    await expect(draft(chapterId, guest.id)).resolves.toBeNull();
    expect(generateLessonCovers).not.toHaveBeenCalled();
  });
});
