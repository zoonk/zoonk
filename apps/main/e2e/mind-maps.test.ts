import { instant } from "@next/playwright";
import { type Response } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { expect, test } from "./fixtures";
import { openAs, pressThrough } from "./study-day";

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
    prisma.lesson.update({ data: { homeChapterId: chapter.id }, where: { id: lesson.id } }),
  ]);

  return { chapter, lessonId: lesson.id, skillId: skill.id };
}

/** A learner whose plan has two chapters (or three), each with one written lesson and no map. */
async function createLearner({ chapters = 2 }: { chapters?: number } = {}) {
  const user = await createE2EUser(getBaseURL());
  const suffix = uniqueTag(6);

  const [goal, ...made] = await Promise.all([
    goalFixture({ timezone: "UTC", title: `Understand atoms ${suffix}`, userId: user.id }),
    ...Array.from({ length: chapters }, (_, index) => createChapter(suffix, index + 1)),
  ]);

  const [first, second, third] = made;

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

  return { first, goal, second, third, user };
}

function isMapStart(request: { method: () => string; url: () => string }) {
  return (
    request.method() === "POST" &&
    /\/chapters\/[^/]+\/mind-map\/generations$/u.test(new URL(request.url()).pathname)
  );
}

/** The Mind maps page's own read of its list, which the page makes after a Create. */
function isListRead(response: Response) {
  return (
    response.request().method() === "GET" &&
    /\/v1\/goals\/[^/]+\/mind-maps$/u.test(new URL(response.url()).pathname)
  );
}

function saveChapterMap({
  chapter,
  goalId,
  userId,
}: {
  chapter: { id: string; title: string };
  goalId: string;
  userId: string;
}) {
  return prisma.savedMindMap.create({
    data: { goalId, kind: "chapter", targetId: chapter.id, title: chapter.title, userId },
  });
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

  await prisma.chapterMindMap.upsert({
    create: { ...map, chapterId, language: "en" },
    update: map,
    where: { chapterId },
  });
}

test.describe("Mind maps", () => {
  test("finishing a chapter shows its map row, which turns ready and opens the map", async ({
    browser,
  }) => {
    const { first, user } = await createLearner();
    const { chapter, lessonId } = first;
    const page = await openAs(browser, user);

    try {
      await page.goto(`/learn/${lessonId}`);
      await expect(page.getByText("A cloud, not a little ball")).toBeVisible();

      const next = page.getByRole("button", { name: /^Continue/u });
      await next.click();

      await expect(page.getByRole("heading", { level: 1, name: "Lesson complete" })).toBeVisible();

      await pressThrough(
        page,
        () => next.click({ timeout: 1000 }),
        page.getByRole("heading", { level: 1, name: "Chapter finished" }),
      );

      await expect(page.getByRole("main").getByText(chapter.title, { exact: true })).toBeVisible();
      const finished = page.getByRole("region", { name: "Chapter finished" });
      await expect(finished.getByText("Drawing the mind map…")).toBeVisible();

      await drawMap(chapter.id);

      // The story's row is named "Mind map", so a map that's ready shows only its Open.
      await finished.getByRole("button", { name: /Open$/u }).click();

      const viewer = page.getByRole("dialog", { name: chapter.title });

      await expect(
        viewer.getByRole("img", { name: `Mind map: ${STRUCTURE.title}. ${STRUCTURE.centralIdea}` }),
      ).toBeVisible();

      const summary = viewer.getByText(STRUCTURE.summary).filter({ visible: true });

      // The picture or its text, not both: the text waits for "As text".
      await expect(summary).toBeHidden();
      await viewer.getByRole("button", { name: "As text" }).click();
      await expect(summary).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  test("a map saved while studying stays in Saved, and one removed there can be saved again", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();

    await Promise.all([drawMap(first.chapter.id), drawMap(second.chapter.id)]);

    const page = await openAs(browser, user);
    const savedCount = () => prisma.savedMindMap.count({ where: { userId: user.id } });

    try {
      await page.goto("/mind-maps");
      const row = page.getByRole("link", { name: new RegExp(second.chapter.title, "u") });
      await expectHydrated(row);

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

  test("a map saved while studying is in Saved when the learner goes Back to Mind maps", async ({
    browser,
  }) => {
    const { first, goal, second, user } = await createLearner();

    await Promise.all([drawMap(first.chapter.id), drawMap(second.chapter.id)]);
    await saveChapterMap({ chapter: first.chapter, goalId: goal.id, userId: user.id });

    const page = await openAs(browser, user);
    await page.setViewportSize({ height: 900, width: 1440 });
    const savedCount = () => prisma.savedMindMap.count({ where: { userId: user.id } });

    try {
      await page.goto("/mind-maps");

      const open = page.getByRole("link", { name: new RegExp(second.chapter.title, "u") });
      await expectHydrated(open);
      await open.click();

      await expect(
        page.getByRole("heading", { level: 1, name: second.chapter.title }),
      ).toBeVisible();

      await page.getByRole("button", { exact: true, name: "Save" }).click();
      await expect(page.getByRole("button", { exact: true, name: "Saved" })).toBeVisible();
      await expect.poll(savedCount).toBe(2);

      await page.goBack();
      await expect(page).toHaveURL(/\/mind-maps$/u);

      const tabs = page.getByRole("navigation", { name: "Mind maps" });
      await tabs.getByRole("link", { name: /^Saved/u }).click();

      const saved = page.getByRole("list", { name: "Saved maps" });

      await expect(
        saved.getByRole("button", { name: `Saved ${second.chapter.title}` }),
      ).toBeVisible();

      await expect(
        saved.getByRole("button", { name: `Saved ${first.chapter.title}` }),
      ).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  test("a map removed from Saved is gone once the learner leaves, even coming back by Back", async ({
    browser,
  }) => {
    const { first, goal, user } = await createLearner();

    await drawMap(first.chapter.id);
    await saveChapterMap({ chapter: first.chapter, goalId: goal.id, userId: user.id });

    const page = await openAs(browser, user);
    await page.setViewportSize({ height: 900, width: 1440 });
    const savedCount = () => prisma.savedMindMap.count({ where: { userId: user.id } });

    try {
      await page.goto("/mind-maps?tab=saved");

      const saved = page.getByRole("list", { name: "Saved maps" });
      const savedMap = saved.getByRole("link", { name: new RegExp(first.chapter.title, "u") });
      const remove = saved.getByRole("button", { name: `Saved ${first.chapter.title}` });

      await remove.click();
      await expect.poll(savedCount).toBe(0);
      await expect(savedMap).toBeVisible();

      await page
        .getByRole("complementary", { name: "Sidebar" })
        .getByRole("link", { name: "Mistakes notebook" })
        .click();

      await expect(page).toHaveURL(/\/mistakes/u);
      await page.goBack();
      await expect(page).toHaveURL(/\/mind-maps\?tab=saved/u);
      await expect(page.getByRole("navigation", { name: "Mind maps" })).toBeVisible();
      await expect(savedMap).toHaveCount(0);
    } finally {
      await page.context().close();
    }
  });

  test("a map removed from Saved opens in Study as not saved, so one press saves it again", async ({
    browser,
  }) => {
    const { first, goal, second, user } = await createLearner();

    await Promise.all([
      drawMap(first.chapter.id),
      drawMap(second.chapter.id),
      saveChapterMap({ chapter: second.chapter, goalId: goal.id, userId: user.id }),
    ]);

    const page = await openAs(browser, user);
    const tabs = page.getByRole("navigation", { name: "Mind maps" });
    const tab = (name: string) => tabs.getByRole("link", { name: new RegExp(`^${name}`, "u") });
    const studyLink = page.getByRole("link", { name: new RegExp(second.chapter.title, "u") });
    const heading = page.getByRole("heading", { level: 1, name: second.chapter.title });
    const savedCount = () => prisma.savedMindMap.count({ where: { userId: user.id } });

    try {
      await page.goto("/mind-maps");
      await studyLink.click();
      await expect(heading).toBeVisible();
      await expect(page.getByRole("button", { exact: true, name: "Saved" })).toBeVisible();
      await page.getByRole("link", { name: "Leave" }).click();

      await tab("Saved").click();

      await page
        .getByRole("list", { name: "Saved maps" })
        .getByRole("button", { name: "Saved" })
        .click();

      await expect.poll(savedCount).toBe(0);

      await tab("Chapter maps").click();

      // Checked on every frame: an older copy shows "Saved" only until the next read, which a
      // retrying assertion would miss.
      const firstMark = page.waitForFunction(
        (title) => {
          const [shownTitle, button] = ["h1", '[data-slot="mind-map-save"]'].map((selector) =>
            [...document.querySelectorAll(selector)].find((element) => element.checkVisibility()),
          );

          return shownTitle?.textContent === title && button?.textContent;
        },
        second.chapter.title,
        { polling: "raf" },
      );

      await studyLink.click();
      const mark = await firstMark;
      expect(await mark.jsonValue()).toBe("Save");

      const save = page.getByRole("button", { exact: true, name: "Save" });
      await save.click();
      await expect.poll(savedCount).toBe(1);
    } finally {
      await page.context().close();
    }
  });

  test("Study opened again after another map turns ready studies both maps", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();

    await drawMap(first.chapter.id);

    const page = await openAs(browser, user);
    const study = page.getByRole("link", { exact: true, name: "Study maps" });
    const heading = (title: string) => page.getByRole("heading", { level: 1, name: title });

    try {
      await page.goto("/mind-maps");
      await study.click();
      await expect(heading(first.chapter.title)).toBeVisible();
      await expect(page.getByRole("link", { name: "Done" })).toBeVisible();
      await page.getByRole("link", { name: "Leave" }).click();

      const secondRow = page.getByRole("listitem").filter({ hasText: second.chapter.title });
      await secondRow.getByRole("button", { name: "Create" }).click();

      await expect(secondRow.getByText("Drawing the mind map…")).toBeVisible();
      await drawMap(second.chapter.id);

      await expect(
        page.getByRole("link", { name: new RegExp(second.chapter.title, "u") }),
      ).toBeVisible({ timeout: 15_000 });

      await study.click();
      await expect(heading(first.chapter.title)).toBeVisible();
      await page.getByRole("button", { name: "Next" }).click();
      await expect(heading(second.chapter.title)).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  test("the study screen shows a map or its text, and keeps the learner's pick from map to map", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();

    await drawMap(first.chapter.id);
    await drawMap(second.chapter.id);

    const page = await openAs(browser, user);
    const heading = (title: string) => page.getByRole("heading", { level: 1, name: title });
    const asText = page.getByRole("tab", { name: "Text" });
    const summary = page.getByText(STRUCTURE.summary).filter({ visible: true });
    const picture = page.getByRole("button", { name: new RegExp(STRUCTURE.title, "u") });

    try {
      await page.goto("/mind-maps");
      await page.getByRole("link", { exact: true, name: "Study maps" }).click();
      await expect(heading(first.chapter.title)).toBeVisible();

      await expect(page.getByRole("tab", { name: "Map" })).toHaveAttribute("aria-selected", "true");
      await expect(picture).toBeVisible();
      await expect(summary).toBeHidden();

      await asText.click();
      await expect(summary).toBeVisible();
      await expect(picture).toBeHidden();

      await page.getByRole("button", { name: "Next" }).click();
      await expect(heading(second.chapter.title)).toBeVisible();
      await expect(asText).toHaveAttribute("aria-selected", "true");
      await expect(summary).toBeVisible();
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

  test("maps the learner starts stay on their way across tabs, and the page shows each as it turns ready", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();
    const page = await openAs(browser, user);
    const tabs = page.getByRole("navigation", { name: "Mind maps" });
    const tab = (name: string) => tabs.getByRole("link", { name: new RegExp(`^${name}`, "u") });
    const tabReads: string[] = [];

    // A copy of a tab from the server can predate the learner's taps, so tabs switch on the page.
    page.on("request", (request) => {
      const url = new URL(request.url());

      if (url.pathname === "/mind-maps" && url.searchParams.has("tab")) {
        tabReads.push(request.url());
      }
    });

    const drawing = (title: string) =>
      page.getByRole("listitem").filter({ hasText: title }).getByText("Drawing the mind map…");

    try {
      await page.goto("/mind-maps");

      await page
        .getByRole("listitem")
        .filter({ hasText: second.chapter.title })
        .getByRole("button", { name: "Create" })
        .click();

      await expect(drawing(second.chapter.title)).toBeVisible();

      await tab("Lesson maps").click();
      await expect(tab("Lesson maps")).toHaveAttribute("aria-current", "page");
      await page.goBack();
      await expect(tab("Chapter maps")).toHaveAttribute("aria-current", "page");
      await expect(drawing(second.chapter.title)).toBeVisible();

      await page
        .getByRole("listitem")
        .filter({ hasText: first.chapter.title })
        .getByRole("button", { name: "Create" })
        .click();

      await expect(drawing(first.chapter.title)).toBeVisible();

      await tab("Lesson maps").click();
      await expect(tab("Lesson maps")).toHaveAttribute("aria-current", "page");
      await tab("Chapter maps").click();
      await expect(tab("Chapter maps")).toHaveAttribute("aria-current", "page");
      await expect(drawing(first.chapter.title)).toBeVisible();
      await expect(drawing(second.chapter.title)).toBeVisible();

      await drawMap(first.chapter.id);

      await expect(
        page.getByRole("link", { name: new RegExp(first.chapter.title, "u") }),
      ).toBeVisible({ timeout: 15_000 });

      await expect(drawing(second.chapter.title)).toBeVisible();
      expect(tabReads).toEqual([]);
    } finally {
      await page.context().close();
    }
  });

  test("the sidebar's Mind maps link keeps a map the learner just started on its way", async ({
    browser,
  }) => {
    const { second, user } = await createLearner();
    const page = await openAs(browser, user);
    const sidebar = page.getByRole("complementary", { name: "Sidebar" });

    const secondRow = page.getByRole("listitem").filter({ hasText: second.chapter.title });

    try {
      await page.goto("/mind-maps");
      const listed = page.waitForResponse(isListRead);
      await secondRow.getByRole("button", { name: "Create" }).click();
      await expect(secondRow.getByText("Drawing the mind map…")).toBeVisible();

      // The list read the Create started has come back, so no reply in flight can mend an older copy.
      await listed;

      await sidebar.getByRole("link", { exact: true, name: "Mind maps" }).click();
      await expect(secondRow.getByText("Drawing the mind map…")).toBeVisible();

      await drawMap(second.chapter.id);

      await expect(
        page.getByRole("link", { name: new RegExp(second.chapter.title, "u") }),
      ).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.context().close();
    }
  });

  test("a save stored while the page mends an older copy leaves the map the learner started on its way", async ({
    browser,
  }) => {
    const { first, goal, second, user } = await createLearner();

    await Promise.all([
      drawMap(first.chapter.id),
      saveChapterMap({ chapter: first.chapter, goalId: goal.id, userId: user.id }),
    ]);

    const page = await openAs(browser, user);
    const sidebar = page.getByRole("complementary", { name: "Sidebar" });
    const tabs = page.getByRole("navigation", { name: "Mind maps" });
    const tab = (name: string) => tabs.getByRole("link", { name: new RegExp(`^${name}`, "u") });
    const routerCopy = Promise.withResolvers<null>();
    const answered = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();
    const delivered = Promise.withResolvers<null>();
    const reads = { count: 0 };

    const secondRow = page.getByRole("listitem").filter({ hasText: second.chapter.title });

    try {
      await page.goto("/mind-maps");
      const listed = page.waitForResponse(isListRead);
      await secondRow.getByRole("button", { name: "Create" }).click();
      await expect(secondRow.getByText("Drawing the mind map…")).toBeVisible();

      // The list read the Create started has come back, so no reply in flight can mend an older copy.
      await listed;

      // The sidebar hands back the copy prefetched before the Create, so the page reads its list
      // again. That read is answered before the removal and arrives after it.
      await page.route(
        (url) => url.pathname.endsWith("/mind-maps"),
        async (route) => {
          const headers = route.request().headers();

          if (headers.rsc && !headers["next-router-prefetch"]) {
            await routerCopy.promise;
          }

          await route.fallback();
        },
      );

      await page.route("**/v1/goals/*/mind-maps", async (route) => {
        reads.count += 1;

        if (reads.count !== 1) {
          await route.continue();
          return;
        }

        const response = await route.fetch();
        answered.resolve(null);
        await release.promise;

        try {
          await route.fulfill({ response });
        } finally {
          delivered.resolve(null);
        }
      });

      await sidebar.getByRole("link", { exact: true, name: "Mind maps" }).click();
      await answered.promise;
      await tab("Saved").click();

      const storing = page.waitForResponse(
        (response) =>
          response.url().endsWith("/mind-maps/saved") && response.request().method() === "POST",
      );

      await page
        .getByRole("list", { name: "Saved maps" })
        .getByRole("button", { name: "Saved" })
        .click();

      const stored = await storing;
      await stored.finished();

      release.resolve(null);
      await delivered.promise;

      await tab("Chapter maps").click();
      await expect(secondRow.getByText("Drawing the mind map…")).toBeVisible();

      await drawMap(second.chapter.id);

      await expect(
        page.getByRole("link", { name: new RegExp(second.chapter.title, "u") }),
      ).toBeVisible({ timeout: 15_000 });
    } finally {
      routerCopy.resolve(null);
      release.resolve(null);
      await page.context().close();
    }
  });

  test("a chapter's map sits under For reference on a phone, beside its summary", async ({
    browser,
  }) => {
    const { first, user } = await createLearner();
    const page = await openAs(browser, user);

    try {
      await page.setViewportSize({ height: 844, width: 390 });
      await page.goto(`/content/chapters/${first.chapter.id}`);

      const reference = page.getByRole("region", { name: "For reference" });
      await expect(reference.getByRole("button", { name: "Create" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Create" })).toHaveCount(1);
    } finally {
      await page.context().close();
    }
  });

  test("a lesson's Close brings back the chapter page with the map the learner started still on its way", async ({
    browser,
  }) => {
    const { first, user } = await createLearner();
    const { chapter } = first;
    const page = await openAs(browser, user);
    const map = page.locator('[data-slot="chapter-map-aside"]');
    const release = Promise.withResolvers<null>();

    try {
      await page.goto("/plan");

      const chapterLink = page
        .getByRole("list", { name: "Your path" })
        .getByRole("link", { name: new RegExp(chapter.title, "u") });

      await chapterLink.click();
      await map.getByRole("button", { name: "Create" }).click();
      await expect(map.getByText("Drawing the mind map…")).toBeVisible();

      await page.getByRole("link", { name: /An almost empty atom/u }).click();
      await expect(page.getByText("A cloud, not a little ball")).toBeVisible();

      // The router shows the copy it kept from before the Create; its own fresh copy can be slow.
      await page.route(
        (url) => url.pathname.endsWith(`/content/chapters/${chapter.id}`),
        async (route) => {
          const headers = route.request().headers();

          if (headers.rsc && !headers["next-router-prefetch"]) {
            await release.promise;
          }

          await route.fallback();
        },
      );

      await page.getByRole("link", { exact: true, name: "Leave" }).click();
      await expect(page.getByRole("heading", { level: 1, name: chapter.title })).toBeVisible();
      await expect(map.getByText("Drawing the mind map…")).toBeVisible();

      await drawMap(chapter.id);

      await expect(map.getByRole("button", { name: "Full screen" })).toBeVisible({
        timeout: 15_000,
      });

      release.resolve(null);
    } finally {
      await page.context().close();
    }
  });

  test("a read of the chapter's map that arrives after the learner saved it leaves the map saved", async ({
    browser,
  }) => {
    const { first, user } = await createLearner();
    const { chapter } = first;

    await drawMap(chapter.id);

    const page = await openAs(browser, user);
    const viewer = page.getByRole("dialog", { name: chapter.title });
    const savedCount = () => prisma.savedMindMap.count({ where: { userId: user.id } });
    const routerCopy = Promise.withResolvers<null>();
    const answered = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();
    const delivered = Promise.withResolvers<null>();

    const chapterLink = page
      .getByRole("list", { name: "Your path" })
      .getByRole("link", { name: new RegExp(chapter.title, "u") });

    try {
      await page.goto("/plan");
      await chapterLink.click();
      await expect(page.getByRole("heading", { level: 1, name: chapter.title })).toBeVisible();

      await page
        .getByRole("complementary", { name: "Sidebar" })
        .getByRole("link", { exact: true, name: "Plan" })
        .click();

      await expect(chapterLink).toBeVisible();

      await page.route(
        (url) => url.pathname.endsWith(`/content/chapters/${chapter.id}`),
        async (route) => {
          const headers = route.request().headers();

          if (headers.rsc && !headers["next-router-prefetch"]) {
            await routerCopy.promise;
          }

          await route.fallback();
        },
      );

      // Opening the chapter again brings back the router's kept copy, so the page reads its map
      // again. That read is answered before the Save and arrives after it.
      await page.route("**/v1/goals/*/chapters/*/mind-map", async (route) => {
        const response = await route.fetch();
        answered.resolve(null);
        await release.promise;

        try {
          await route.fulfill({ response });
        } finally {
          delivered.resolve(null);
        }
      });

      await chapterLink.click();
      await answered.promise;
      await page.getByRole("button", { name: "Full screen" }).click();

      const storing = page.waitForResponse(
        (response) =>
          response.url().endsWith("/mind-maps/saved") && response.request().method() === "POST",
      );

      await viewer.getByRole("button", { exact: true, name: "Save" }).click();
      const stored = await storing;
      await stored.finished();

      release.resolve(null);
      await delivered.promise;

      // Still saved, so the next press removes it rather than saving it again.
      const saved = viewer.getByRole("button", { exact: true, name: "Saved" });
      await expect(saved).toBeVisible();
      await saved.click();
      await expect.poll(savedCount).toBe(0);
    } finally {
      routerCopy.resolve(null);
      release.resolve(null);
      await page.context().close();
    }
  });

  test("a newer read of the list that allows maps wins over Create all's older refusal and its own read", async ({
    browser,
  }) => {
    const { first, user } = await createLearner({ chapters: 3 });
    const page = await openAs(browser, user);
    const notMade = page.getByRole("region", { name: "No map yet" });
    const held = Promise.withResolvers<null>();

    try {
      await page.goto("/mind-maps");

      // A map on its way keeps the page reading its list.
      const firstRow = page.getByRole("listitem").filter({ hasText: first.chapter.title });
      const firstRead = page.waitForResponse(isListRead);
      await firstRow.getByRole("button", { exact: true, name: "Create" }).click();
      await firstRead;
      await expect(firstRow.getByText("Drawing the mind map…")).toBeVisible();

      await page.route("**/v1/goals/*/mind-maps/generations", (route) =>
        route.fulfill({
          json: {
            accepted: [],
            joined: [],
            stop: {
              availableAt: new Date(Date.now() - 60_000).toISOString(),
              period: "rolling30Days",
              reason: "limitReached",
              resource: "mindMap",
            },
            unstarted: [],
          },
        }),
      );

      // Create all's own read of the list is held until a newer read has come back.
      let holding = true;
      const heldRead = Promise.withResolvers<null>();

      await page.route("**/v1/goals/*/mind-maps", async (route) => {
        if (!holding) {
          await route.continue();
          return;
        }

        holding = false;
        const response = await route.fetch();
        heldRead.resolve(null);
        await held.promise;
        await route.fulfill({ response });
      });

      await notMade.getByRole("button", { name: "Create all" }).click();
      await heldRead.promise;
      await expect(notMade.getByText("You've used your mind maps")).toBeVisible();

      await drawMap(first.chapter.id);

      await expect(
        page.getByRole("link", { name: new RegExp(first.chapter.title, "u") }),
      ).toBeVisible({ timeout: 20_000 });

      const olderRead = page.waitForResponse(isListRead);
      held.resolve(null);
      await olderRead;

      await expect(notMade.getByText("You've used your mind maps")).toBeHidden();
      await expect(notMade.getByRole("button", { name: "Create all" })).toBeVisible();
    } finally {
      held.resolve(null);
      await page.context().close();
    }
  });

  test("a row refused once the maps run out reads the list, and its offer stops every Create on the page", async ({
    browser,
  }) => {
    const { first, user } = await createLearner({ chapters: 3 });
    const page = await openAs(browser, user);
    const notMade = page.getByRole("region", { name: "No map yet" });

    try {
      await page.goto("/mind-maps");
      await expect(notMade.getByRole("button", { name: "Create all" })).toBeVisible();

      // The maps run out after the page was drawn, so it still offers Create.
      await usageRecordsFixture({
        count: 3,
        createdAt: new Date(),
        kind: "mindMap",
        userId: user.id,
      });

      const reread = page.waitForResponse(isListRead);

      await notMade
        .getByRole("listitem")
        .filter({ hasText: first.chapter.title })
        .getByRole("button", { exact: true, name: "Create" })
        .click();

      await reread;

      await expect(notMade.getByText("No more new mind maps today")).toHaveCount(1);
      await expect(notMade.getByRole("link", { name: "Subscribe" })).toHaveCount(1);
      await expect(notMade.getByRole("button", { exact: true, name: "Create" })).toHaveCount(0);
      await expect(notMade.getByRole("button", { name: "Create all" })).toBeHidden();
    } finally {
      await page.context().close();
    }
  });

  test("with the maps used up, the empty list doesn't promise a map for every finished chapter", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();

    await Promise.all([
      prisma.lesson.update({ data: { contentStatus: "pending" }, where: { id: first.lessonId } }),
      prisma.lesson.update({ data: { contentStatus: "pending" }, where: { id: second.lessonId } }),
      usageRecordsFixture({ count: 3, createdAt: new Date(), kind: "mindMap", userId: user.id }),
    ]);

    const page = await openAs(browser, user);

    try {
      await page.goto("/mind-maps");
      await expect(page.getByText("No chapter maps yet.", { exact: true })).toBeVisible();
      await expect(page.getByText(/Every chapter you finish gets one/u)).toBeHidden();
    } finally {
      await page.context().close();
    }
  });

  test("a free learner out of maps for the day sees why, and no chapter offers to create one", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();

    await Promise.all([
      drawMap(first.chapter.id),
      prisma.lesson.update({ data: { contentStatus: "pending" }, where: { id: second.lessonId } }),
      usageRecordsFixture({ count: 3, createdAt: new Date(), kind: "mindMap", userId: user.id }),
    ]);

    const page = await openAs(browser, user);
    const notMade = page.getByRole("region", { name: "No map yet" });

    try {
      await page.goto("/mind-maps");
      await expect(notMade.getByText("No more new mind maps today")).toBeVisible();
      await expect(notMade.getByRole("link", { name: "Subscribe" })).toBeVisible();

      // Nothing here can start, so the chapters fold behind one row under the limit.
      const fold = notMade.getByRole("button", { name: /chapters? with no map$/u });
      await fold.click();

      const row = notMade.getByRole("listitem").filter({ hasText: second.chapter.title });
      await expect(row.getByText("1 lesson to write", { exact: true })).toBeVisible();
      await expect(row.getByRole("button", { name: "Create" })).toBeHidden();

      await expect(
        notMade.getByText("Creating maps counts toward your free lessons."),
      ).toBeHidden();

      await notMade.getByRole("link", { name: "Subscribe" }).click();
      await expect(page).toHaveURL(/\/subscription$/u);
      await page.goBack();
      await expect(page).toHaveURL(/\/mind-maps$/u);
      await expect(notMade.getByText("No more new mind maps today")).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  for (const refusal of [
    {
      limit: { availableAt: null, limit: 20, period: "total" },
      line: "This chapter has more lessons than you get for free.",
      title: "This map needs a subscription",
    },
    {
      limit: {
        availableAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        limit: 20,
        period: "rolling30Days",
      },
      line: /^You'll have enough on .+, or subscribe to create it now\.$/u,
      title: "Not enough free lessons for this map yet",
    },
  ]) {
    test(`a map whose lessons don't fit (${refusal.limit.period}) says so without saying the free lessons are used`, async ({
      browser,
    }) => {
      const { second, user } = await createLearner();
      const page = await openAs(browser, user);
      const row = page.getByRole("listitem").filter({ hasText: second.chapter.title });

      try {
        await page.route("**/generations", (route) =>
          route.fulfill({
            json: {
              error: {
                code: "USAGE_LIMIT_REACHED",
                details: { limit: { ...refusal.limit, resource: "chapterLessons", tier: "free" } },
              },
            },
            status: 402,
          }),
        );

        await page.goto("/mind-maps");
        await row.getByRole("button", { name: "Create" }).click();

        await expect(row.getByText(refusal.title)).toBeVisible();
        await expect(row.getByText(refusal.line)).toBeVisible();
        await expect(row.getByRole("link", { name: "Subscribe" })).toBeVisible();
        await expect(row.getByText(/free lessons are used|used your free lessons/u)).toBeHidden();
      } finally {
        await page.context().close();
      }
    });
  }

  test("a read of the list that comes back late doesn't undo a map started after it", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner();
    const page = await openAs(browser, user);
    const row = (title: string) => page.getByRole("listitem").filter({ hasText: title });
    const mapLink = (title: string) => page.getByRole("link", { name: new RegExp(title, "u") });
    const drawn = Promise.withResolvers<null>();
    const answered = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();
    const delivered = Promise.withResolvers<null>();
    const reads = { count: 0 };

    try {
      await page.goto("/mind-maps");

      // The page's first read of the list is answered before the second map starts, and arrives
      // only after the page has read the list again.
      await page.route("**/v1/goals/*/mind-maps", async (route) => {
        reads.count += 1;

        if (reads.count !== 1) {
          await route.continue();
          return;
        }

        await drawn.promise;
        const response = await route.fetch();
        answered.resolve(null);
        await release.promise;

        try {
          await route.fulfill({ response });
        } finally {
          delivered.resolve(null);
        }
      });

      await row(first.chapter.title).getByRole("button", { name: "Create" }).click();
      await drawMap(first.chapter.id);
      drawn.resolve(null);
      await answered.promise;

      await row(second.chapter.title).getByRole("button", { name: "Create" }).click();
      await expect(mapLink(first.chapter.title)).toBeVisible();
      await expect(row(second.chapter.title).getByText("Drawing the mind map…")).toBeVisible();

      release.resolve(null);
      await delivered.promise;
      await drawMap(second.chapter.id);

      // Only a page still following the second map sees it turn ready.
      await expect(mapLink(second.chapter.title)).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.context().close();
    }
  });

  test("a request that didn't reach the server says so until the page's next read comes through", async ({
    browser,
  }) => {
    const { first, second, user } = await createLearner({ chapters: 3 });
    const page = await openAs(browser, user);
    const row = (title: string) => page.getByRole("listitem").filter({ hasText: title });
    const secondRow = row(second.chapter.title);
    const message = "We couldn't reach the server. Check your connection.";
    const unreachable = page.getByText(message, { exact: true }).filter({ visible: true });

    try {
      await page.goto("/mind-maps");
      await row(first.chapter.title).getByRole("button", { name: "Create" }).click();
      await expect(row(first.chapter.title).getByText("Drawing the mind map…")).toBeVisible();

      // Two chapters are left to start once the first map is on its way, so the page offers both.
      const createRest = page.getByRole("button", { name: "Create all" });
      await expect(createRest).toBeVisible();

      await page.route("**/generations", (route) => route.abort());
      await secondRow.getByRole("button", { name: "Create" }).click();
      await createRest.click();

      // Both requests say so: the row's in the row, the button's under the button.
      await expect(secondRow.getByRole("button", { name: "Try again" })).toBeVisible();
      await expect(unreachable).toHaveCount(2);

      // The first map is still drawing, so the page reads the list again within a few seconds.
      await expect(unreachable).toHaveCount(0, { timeout: 15_000 });
      await expect(secondRow.getByRole("button", { name: "Create" })).toBeVisible();
    } finally {
      await page.context().close();
    }
  });
});
