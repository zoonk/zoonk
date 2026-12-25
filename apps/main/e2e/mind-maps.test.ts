import { randomUUID } from "node:crypto";
import { instant } from "@next/playwright";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { normalizeString } from "@zoonk/utils/string";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";

/** A one-pixel picture, so the map has a thumbnail without a file to serve. */
const PICTURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HJ4BAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const STRUCTURE = {
  branches: ["Nucleus", "Electron", "Empty space"].map((title) => ({
    drawing: title,
    explanation: `What ${title} means`,
    points: [title],
    title,
  })),
  centralIdea: "An atom is mostly empty",
  comparison: null,
  summary: "A tiny nucleus with electrons around it",
  title: "Inside the atom",
};

async function createChapter(goalSuffix: string, position: number) {
  const suffix = `${goalSuffix}-${position}`;

  const [chapter, skill, { lesson }] = await Promise.all([
    libraryChapterFixture({ title: `Inside the atom ${suffix}` }),
    skillFixture({ name: `Atoms ${suffix}` }),
    playableLessonFixture({ lesson: { title: "An almost empty atom" }, steps: ["explanation"] }),
  ]);

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    db
      .update(tables.lessons)
      .set({ homeChapterId: chapter.id })
      .where(eq(tables.lessons.id, lesson.id)),
  ]);

  return { chapter, lessonId: lesson.id, skillId: skill.id };
}

/** A learner whose plan has two chapters, each with one written lesson and no map. */
async function createLearner() {
  const user = await createE2EUser(getBaseURL());
  const suffix = uniqueTag(6);

  const [goal, ...made] = await Promise.all([
    goalFixture({ timezone: "UTC", title: `Understand atoms ${suffix}`, userId: user.id }),
    ...Array.from({ length: 2 }, (_, index) => createChapter(suffix, index + 1)),
  ]);

  const [first, second] = made;

  if (!first || !second) {
    throw new Error("A learner needs at least two chapters.");
  }

  await Promise.all([
    planFixture({
      goalId: goal.id,
      items: made.map(({ chapter, lessonId, skillId }) => ({
        chapterId: chapter.id,
        lessonId,
        skillId,
      })),
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  return { first, second, user };
}

/** A finished map the learner made from their own notes, which only they can open. */
async function createOwnMap(userId: string) {
  const title = `My atom notes ${uniqueTag(6)}`;
  const key = `${userId}:${normalizeString(title)}`;

  const map = foundRow(
    await db
      .insert(tables.mindMaps)
      .values({
        generatedAt: new Date(),
        identityKey: key,
        imageCheckedAt: new Date(),
        imageHeight: 1,
        imageUrl: PICTURE,
        imageWidth: 1,
        language: "en",
        normalizedTitle: normalizeString(title),
        ownerId: userId,
        scope: title,
        status: "completed",
        structure: STRUCTURE,
        thumbnailUrl: PICTURE,
        title,
        visibility: "private",
      })
      .returning(),
  );

  const row = foundRow(
    await db
      .insert(tables.learnerMindMaps)
      .values({
        clientKey: randomUUID(),
        inputHash: randomUUID(),
        language: "en",
        mindMapId: map.id,
        status: "linked",
        title,
        userId,
        words: "Map my atom notes",
      })
      .returning(),
  );

  return { id: row.id, title };
}

function isMapStart(request: { method: () => string; url: () => string }) {
  return (
    request.method() === "POST" &&
    /\/chapters\/[^/]+\/mind-map\/generations$/u.test(new URL(request.url()).pathname)
  );
}

/** The model's part: the API's E2E build holds a workflow's model calls, so its run never ends. */
async function drawMap(chapterId: string) {
  const map = {
    imageHeight: 1,
    imageUrl: PICTURE,
    imageWidth: 1,
    status: "completed" as const,
    structure: STRUCTURE,
    thumbnailUrl: PICTURE,
  };

  await db
    .insert(tables.chapterMindMaps)
    .values({ ...map, chapterId, language: "en" })
    .onConflictDoUpdate({ set: map, target: tables.chapterMindMaps.chapterId });
}

/**
 * Under `instant()` nothing the server reads at tap time arrives, so a read that drops out of the
 * page's prefetch leaves the tap on its skeleton.
 */
test.describe("Mind maps' instant taps", () => {
  test("Mind maps opens from Today with the learner's maps, and their own map opens from the list", async ({
    browser,
  }) => {
    const { first, user } = await createLearner();
    const [ownMap] = await Promise.all([createOwnMap(user.id), drawMap(first.chapter.id)]);
    const page = await openAs(browser, user);

    try {
      const prefetched = waitForFullPrefetch(page, "/mind-maps");
      await page.goto("/today");

      const mindMaps = page
        .getByRole("complementary", { name: "Sidebar" })
        .getByRole("link", { exact: true, name: "Mind maps" });

      await expectHydrated(mindMaps);
      await prefetched;

      await instant(page, async () => {
        await mindMaps.click();

        await expect(page.getByRole("link", { name: /^Yours/u })).toContainText("1");

        await expect(
          page.getByRole("link", { name: new RegExp(`^${first.chapter.title}`, "u") }),
        ).toBeVisible();
      });

      const ownPrefetched = waitForFullPrefetch(page, `/mind-maps/${ownMap.id}`);
      await page.getByRole("link", { name: /^Yours/u }).click();

      const own = page
        .getByRole("list", { name: "Your maps" })
        .getByRole("link", { name: new RegExp(ownMap.title, "u") });

      await expectHydrated(own);
      await ownPrefetched;

      await instant(page, async () => {
        await own.click();

        await expect(page.getByRole("heading", { level: 1, name: ownMap.title })).toBeVisible();
      });
    } finally {
      await page.context().close();
    }
  });
});

test.describe("Mind maps", () => {
  test("a map saved while studying stays in Saved, and one removed there can be saved again", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();

    await Promise.all([drawMap(first.chapter.id), drawMap(second.chapter.id)]);

    const page = await openAs(browser, user);

    const savedCount = () =>
      db.$count(tables.savedMindMaps, eq(tables.savedMindMaps.userId, user.id));

    try {
      // The row's link prefetches as soon as it's on screen, which can be before it hydrates.
      const prefetched = page.waitForResponse(async (response) => {
        const url = new URL(response.url());

        if (
          url.pathname !== "/mind-maps/study" ||
          url.searchParams.get("at") !== second.chapter.id ||
          !response.ok()
        ) {
          return false;
        }

        const content = await response.text();
        return content.includes(STRUCTURE.summary);
      });

      await page.goto("/mind-maps");
      const row = page.getByRole("link", { name: new RegExp(second.chapter.title, "u") });
      await expectHydrated(row);

      await row.hover();
      await prefetched;

      await instant(page, async () => {
        await row.click();

        await expect(
          page.getByRole("heading", { level: 1, name: second.chapter.title }),
        ).toBeVisible();
      });

      await page.getByRole("button", { exact: true, name: "Save" }).click();

      await expect(page.getByRole("button", { exact: true, name: "Saved" })).toBeVisible();
      await expect.poll(savedCount).toBe(1);

      await page.getByRole("button", { name: "Previous map" }).click();

      await expect(
        page.getByRole("heading", { level: 1, name: first.chapter.title }),
      ).toBeVisible();

      await page.getByRole("link", { name: "Leave" }).click();

      // The router keeps the Study page it left alive; opening a map again starts on that map.
      await page.getByRole("link", { name: new RegExp(second.chapter.title, "u") }).click();

      await expect(
        page.getByRole("heading", { level: 1, name: second.chapter.title }),
      ).toBeVisible();

      await page.getByRole("link", { name: "Leave" }).click();

      const tabs = page.getByRole("navigation", { name: "Mind maps" });
      await tabs.getByRole("link", { name: /^Saved/u }).click();

      const saved = page.getByRole("list", { name: "Saved maps" });
      const savedMap = saved.getByRole("link", { name: new RegExp(second.chapter.title, "u") });

      await expect(savedMap).toBeVisible();

      await saved.getByRole("button", { name: `Saved ${second.chapter.title}` }).click();

      await expect.poll(savedCount).toBe(0);

      // The row stays until the learner leaves, out of the tab's count, so a tap saves it again.
      const again = saved.getByRole("button", { name: `Save ${second.chapter.title}` });

      await expect(savedMap).toBeVisible();
      await expect(again).toHaveAttribute("aria-pressed", "false");
      await expect(tabs.getByRole("link", { name: /^Saved/u })).not.toContainText("1");

      await again.click();

      await expect.poll(savedCount).toBe(1);
    } finally {
      await page.context().close();
    }
  });

  test("a Create tapped twice before the page hydrates shows at once and starts one map", async ({
    browser,
  }) => {
    const { second, user } = await createLearner();
    const page = await openAs(browser, user);
    const starts: string[] = [];
    const row = page.getByRole("listitem").filter({ hasText: second.chapter.title });
    const create = row.getByRole("button", { name: "Create" });

    page.on("request", (request) => {
      if (isMapStart(request)) {
        starts.push(request.url());
      }
    });

    try {
      const release = await holdScripts(page);
      await page.goto("/mind-maps", { waitUntil: "domcontentloaded" });

      await create.click();

      await expect(create).toHaveAttribute("aria-busy", "true");

      await create.click();
      await release();

      await expect(row.getByText("Drawing the mind map…")).toBeVisible();
      expect(starts).toHaveLength(1);

      await page.reload();

      await expect(row.getByText("Drawing the mind map…")).toBeVisible();
      expect(starts).toHaveLength(1);
    } finally {
      await page.context().close();
    }
  });
});
