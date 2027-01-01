import { randomUUID } from "node:crypto";
import { instant } from "@next/playwright";
import { type Route } from "@playwright/test";
import { db, eq, tables } from "@zoonk/db";
import { getAiOrganization } from "@zoonk/e2e/fixtures/orgs";
import { waitForFullPrefetch, waitForStaticPagePrefetch } from "@zoonk/e2e/full-prefetch";
import { centerOf, expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { type Page, expect, test } from "./fixtures";
import { confirmLessonWriter, writeLessonElsewhere } from "./lesson-writer";

async function createLibraryCourse() {
  const id = uniqueTag();
  const org = await getAiOrganization();

  const course = await courseFixture({
    description: `How the smallest things behave ${id}`,
    isPublished: true,
    language: "en",
    organizationId: org.id,
    slug: `e2e-quantum-${id}`,
    title: `E2E Quantum Physics ${id}`,
  });

  const [firstChapter, chapter] = await Promise.all([
    libraryChapterFixture({ homeCourseId: course.id, slug: `waves-${id}`, title: `Waves ${id}` }),
    libraryChapterFixture({
      homeCourseId: course.id,
      objectives: [`Explain why atoms are stable ${id}`],
      slug: `inside-the-atom-${id}`,
      title: `Inside the atom ${id}`,
    }),
  ]);

  const [written, unwritten] = await Promise.all([
    libraryLessonFixture({
      contentStatus: "completed",
      description: `If it did, atoms wouldn't exist ${id}`,
      estimatedMinutes: 5,
      homeChapterId: chapter.id,
      slug: `why-electrons-stay-${id}`,
      summary: { ideas: [{ text: `The planet picture can't work ${id}` }] },
      title: `Why doesn't the electron fall into the nucleus ${id}`,
    }),
    libraryLessonFixture({
      homeChapterId: chapter.id,
      slug: `electron-shells-${id}`,
      summary: { ideas: [{ text: `How its shells fill ${id}` }] },
      title: `How do electrons fill the shells ${id}`,
    }),
  ]);

  await Promise.all([
    courseChapterFixture({ chapterId: firstChapter.id, courseId: course.id, position: 0 }),
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 1 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: written.id, position: 0 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: unwritten.id, position: 1 }),
    libraryStepFixture({
      content: {
        options: [
          { id: "planet", isCorrect: false, text: "Yes, like a tiny planet" },
          { id: "cloud", isCorrect: true, text: "No, it's more like a cloud" },
        ],
        question: "Does the electron circle the nucleus like Earth circles the Sun?",
        reveal: "It spreads out into a cloud of places where it could be.",
        variant: "guess",
      },
      kind: "hook",
      lessonId: written.id,
      position: 0,
    }),
    libraryStepFixture({
      content: { text: "This second screen only loads in the player." },
      kind: "explanation",
      lessonId: written.id,
      position: 1,
    }),
    libraryStepFixture({
      content: {
        basis: null,
        options: [
          { id: "a", isCorrect: true, reason: "Right.", text: "A cloud" },
          {
            id: "b",
            isCorrect: false,
            reason: "A planet would give off light and spiral in.",
            text: "A planet",
          },
        ],
        question: "Which picture fits?",
      },
      kind: "check",
      lessonId: written.id,
      position: 2,
    }),
  ]);

  const coursePath = `/b/${org.slug}/c/${course.slug}`;
  const chapterPath = `${coursePath}/ch/${chapter.slug}`;

  return {
    chapter,
    chapterPath,
    course,
    coursePath,
    firstChapter,
    id,
    lessonPath: `${chapterPath}/l/${written.slug}`,
    unwritten,
    unwrittenPath: `${chapterPath}/l/${unwritten.slug}`,
    written,
  };
}

async function writeLessonWhenFollowed({ lessonId, page }: { lessonId: string; page: Page }) {
  const runId = `e2e-public-start-${randomUUID()}`;
  const asked: string[] = [];
  await confirmLessonWriter({ lessonId, page, runId });

  page.on("request", (sent) => {
    if (sent.method() === "POST" && sent.url().includes("/generations")) {
      asked.push(sent.url());
    }
  });

  await page.route("**/v1/library/lessons/*/generations", (route) =>
    route.fulfill({ json: { generationId: runId, status: "generating" }, status: 202 }),
  );

  await page.route(`**/v1/generations/${runId}`, (route) =>
    route.fulfill({ json: { id: runId, status: "running" }, status: 200 }),
  );

  await page.route(`**/v1/generations/${runId}/events**`, async (route) => {
    await writeLessonElsewhere(lessonId);

    const events = [
      { entityId: lessonId, status: "started", step: "writeLesson" },
      { entityId: lessonId, status: "completed", step: "writeLesson" },
      { entityId: lessonId, status: "completed", step: "lessonReady" },
    ];

    await route.fulfill({
      body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
      contentType: "text/event-stream",
      status: 200,
    });
  });

  return { asked, runId };
}

/** Under `instant()` nothing the server renders at the tap arrives, so the page must come whole from its link's prefetch. */
test.describe("a tap inside the public Library", () => {
  test("shows a lesson from its link's prefetch on its chapter's page", async ({ page }) => {
    const { chapterPath, id, lessonPath, written } = await createLibraryCourse();
    const prefetched = waitForFullPrefetch(page, lessonPath);

    await page.goto(chapterPath);

    const lesson = page.getByRole("main").getByRole("link", { name: written.title }).first();

    await expectHydrated(lesson);
    await prefetched;

    await instant(page, async () => {
      await lesson.click();

      await expect(page.getByRole("heading", { level: 1, name: written.title })).toBeVisible();
      await expect(page.getByText(`The planet picture can't work ${id}`)).toBeVisible();
    });
  });

  test("shows a chapter from its link's prefetch on its course's page", async ({ page }) => {
    const { chapter, chapterPath, coursePath, written } = await createLibraryCourse();
    const prefetched = waitForFullPrefetch(page, chapterPath);

    await page.goto(coursePath);

    const link = page.getByRole("main").getByRole("link", { name: chapter.title }).first();

    await expectHydrated(link);

    // A link prefetches once it's on screen, and the outline starts below the first screen.
    await link.scrollIntoViewIfNeeded();
    await prefetched;

    await instant(page, async () => {
      await link.click();

      await expect(page.getByRole("heading", { level: 1, name: chapter.title })).toBeVisible();
      await expect(page.getByRole("link", { name: written.title }).first()).toBeVisible();
    });
  });

  test("shows a course from its link's prefetch on its chapter's page", async ({ page }) => {
    const { chapter, chapterPath, course, coursePath } = await createLibraryCourse();
    const prefetched = waitForStaticPagePrefetch(page, coursePath);

    await page.goto(chapterPath);

    const link = page.getByRole("main").getByRole("link", { name: course.title }).first();

    await expectHydrated(link);
    await prefetched;

    await instant(page, async () => {
      await link.click();

      await expect(page.getByRole("heading", { level: 1 })).toContainText(course.title);
      await expect(page.getByRole("link", { name: chapter.title }).first()).toBeVisible();
    });
  });

  test("shows a course's first question from its Start course link's prefetch", async ({
    page,
  }) => {
    const { course, coursePath } = await createLibraryCourse();
    const prefetched = waitForFullPrefetch(page, `/start/course/${course.id}`);

    await page.goto(coursePath);

    const start = page.getByRole("main").getByRole("link", { name: "Start course" }).first();

    await expectHydrated(start);
    await prefetched;

    await instant(page, async () => {
      await start.click();

      await expect(
        page.getByRole("heading", { level: 1, name: "How much do you already know?" }),
      ).toBeVisible();
    });
  });
});

test.describe("public Library lesson page", () => {
  test("starts a lesson that isn't written yet only on a tap, and plays it once written", async ({
    page,
  }) => {
    const { id, unwritten, unwrittenPath } = await createLibraryCourse();
    const { asked, runId } = await writeLessonWhenFollowed({ lessonId: unwritten.id, page });

    await page.goto(unwrittenPath);

    await expect(
      page.getByRole("heading", { level: 1, name: `How do electrons fill the shells ${id}` }),
    ).toBeVisible();

    const start = page.getByRole("button", { name: "Start the lesson" });

    await expect(start).toBeVisible();

    const before = await page.request.get("/api/auth/get-session");

    expect(await before.json()).toBeNull();
    expect(asked).toStrictEqual([]);

    const followed = page.waitForRequest(`**/v1/generations/${runId}/events**`);
    await start.click();

    await expect(page).toHaveURL(
      new RegExp(`/learn/${unwritten.id}\\?from=${encodeURIComponent(unwrittenPath)}$`, "u"),
    );

    await followed;

    await expect(page.getByText(playableStepContent.explanation.title)).toBeVisible();
    expect(asked).toHaveLength(1);

    const session = await page.request.get("/api/auth/get-session");

    expect(await session.json()).toMatchObject({ user: { isAnonymous: true } });

    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByText(playableStepContent.check.question).last()).toBeVisible();
  });

  test("opens the player from an answer tapped before the page hydrates, with that answer only", async ({
    page,
  }) => {
    const { lessonPath, written } = await createLibraryCourse();
    const player = new RegExp(`/learn/${written.id}\\?`, "u");
    const opening: Route[] = [];

    await holdScripts(page);

    // Held, so the second tap lands while the first answer's page is still on its way.
    await page.route(player, (route) => {
      opening.push(route);
    });

    await page.goto(lessonPath, { waitUntil: "domcontentloaded" });

    const [cloud, planet] = await Promise.all([
      centerOf(page.getByRole("button", { name: "No, it's more like a cloud" })),
      centerOf(page.getByRole("button", { name: "Yes, like a tiny planet" })),
    ]);

    await page.mouse.click(cloud.x, cloud.y);

    await expect.poll(() => opening.length).toBe(1);

    await page.mouse.click(planet.x, planet.y);
    await page.unroute(player);
    await opening[0]?.fallback();

    await expect(page).toHaveURL(new RegExp(`/learn/${written.id}\\?.*answer=cloud`, "u"));
    expect(opening).toHaveLength(1);
  });

  test("starts the lesson from a Start pressed before the page hydrates, once it does", async ({
    page,
  }) => {
    const { unwritten, unwrittenPath } = await createLibraryCourse();
    const { asked } = await writeLessonWhenFollowed({ lessonId: unwritten.id, page });

    const release = await holdScripts(page);
    await page.goto(unwrittenPath, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Start the lesson" }).click();
    await release();

    await expect(page).toHaveURL(
      new RegExp(`/learn/${unwritten.id}\\?from=${encodeURIComponent(unwrittenPath)}$`, "u"),
    );

    await expect(page.getByText(playableStepContent.explanation.title)).toBeVisible();
    expect(asked).toHaveLength(1);
  });
});

const CRAWLER = "Mozilla/5.0 (compatible; GPTBot/1.4; +https://openai.com/gptbot)";

/** What a page says and tells search engines, whichever version of it this is. */
function readPage(page: Page) {
  return page.evaluate(() => ({
    blocks: [...document.querySelectorAll("main :is(h1, p, li > a, li:not(:has(*)))")].map(
      (block) => block.textContent,
    ),
    head: {
      canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
      heading: document.querySelector("h1")?.textContent,
      jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map(
        (script) => JSON.parse(script.textContent) as unknown,
      ),
      language: document.documentElement.lang,
      tags: Object.fromEntries(
        ["description", "robots", "og:image", "og:title", "twitter:card"].map((name) => [
          name,
          document.querySelector<HTMLMetaElement>(`meta[name="${name}"], meta[property="${name}"]`)
            ?.content,
        ]),
      ),
      title: document.title,
    },
    links: [
      ...new Set(
        [...document.querySelectorAll("a")]
          .map((link) => new URL(link.href).pathname)
          .filter((path) => path.startsWith("/b/")),
      ),
    ].toSorted(),
    words: document.body.textContent,
  }));
}

test.describe("a Library page for a reader that runs no scripts", () => {
  for (const kind of ["chapter", "written lesson", "lesson nobody has asked for yet"] as const) {
    test(`has the words, links and head a person's page has, and no others, for a ${kind}`, async ({
      page,
      request,
    }) => {
      const { chapter, chapterPath, id, lessonPath, unwritten, unwrittenPath, written } =
        await createLibraryCourse();

      const { path, words } = {
        chapter: {
          path: chapterPath,
          words: [chapter.description, `Explain why atoms are stable ${id}`, unwritten.title],
        },
        "lesson nobody has asked for yet": {
          path: unwrittenPath,
          words: [unwritten.description, `How its shells fill ${id}`, written.title],
        },
        "written lesson": {
          path: lessonPath,
          words: [
            "Does the electron circle the nucleus like Earth circles the Sun?",
            "No, it's more like a cloud",
            `The planet picture can't work ${id}`,
          ],
        },
      }[kind];

      await page.goto(path);

      await expect(page.getByText(words[0] ?? "").first()).toBeVisible();

      const forPeople = await readPage(page);

      const response = await request.get(path, { headers: { "user-agent": CRAWLER } });
      const html = await response.text();

      expect(html).not.toMatch(/<script(?! type="application\/ld\+json")/u);

      await page.setContent(html);
      const forCrawlers = await readPage(page);

      expect(forCrawlers.head).toStrictEqual(forPeople.head);
      expect(forCrawlers.links).toStrictEqual(forPeople.links);

      const missing = words.filter((word) => !forCrawlers.words.includes(word));
      const extra = forCrawlers.blocks.filter((said) => !forPeople.words.includes(said));

      expect({ extra, missing }).toStrictEqual({ extra: [], missing: [] });
    });
  }

  test("answers with the status of a page that's gone, moved or asked for at the wrong address", async ({
    request,
  }) => {
    const { chapterPath, coursePath, lessonPath } = await createLibraryCourse();

    const ask = async (path: string) => {
      const response = await request.get(path, {
        headers: { "user-agent": CRAWLER },
        maxRedirects: 0,
      });

      const { location } = response.headers();
      return [response.status(), location ? new URL(location, "http://x").pathname : null];
    };

    await expect(ask(`${coursePath}-gone/ch/waves`)).resolves.toStrictEqual([404, null]);
    await expect(ask(`${coursePath}/ch/gone`)).resolves.toStrictEqual([308, coursePath]);
    await expect(ask(`${chapterPath}/l/gone`)).resolves.toStrictEqual([308, coursePath]);
    await expect(ask(`/crawler${lessonPath}`)).resolves.toStrictEqual([308, lessonPath]);
  });

  test("keeps a lesson's words from adding markup", async ({ request }) => {
    const { chapterPath, id, unwritten, unwrittenPath } = await createLibraryCourse();
    const title = `</title><script>alert(1)</script>"><img src=x ${id}`;
    await db.update(tables.lessons).set({ title }).where(eq(tables.lessons.id, unwritten.id));

    const pages = await Promise.all(
      [unwrittenPath, chapterPath].map(async (path) => {
        const response = await request.get(path, { headers: { "user-agent": CRAWLER } });
        return response.text();
      }),
    );

    for (const html of pages) {
      expect(html).toContain("&lt;script&gt;alert(1)");
      expect(html).not.toMatch(/<script>|<img/u);
    }
  });
});

test.describe("public Library chapter and course pages", () => {
  test("keeps a course's description inside its structured data, where it can't add markup", async ({
    request,
  }) => {
    const { course, coursePath, id } = await createLibraryCourse();

    const description = `How the smallest things behave ${id}: </script><h1>Injected heading ${id}</h1><script type="application/ld+json">`;

    await db.update(tables.courses).set({ description }).where(eq(tables.courses.id, course.id));

    const response = await request.get(coursePath);
    const html = await response.text();
    // Crawlers read the server HTML before hydration can repair script breakout markup.
    const serverItems = [
      ...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>(?<json>.*?)<\/script>/gsu),
    ].map((match) => JSON.parse(match.groups?.json ?? "") as Record<string, unknown>);

    expect(serverItems).toContainEqual(expect.objectContaining({ "@type": "Course", description }));
  });
});

test.describe("public Library in another app language", () => {
  test("shows a course's chapter and lesson in the learner's language", async ({ page }) => {
    const { chapter, chapterPath, lessonPath, written } = await createLibraryCourse();

    await page.goto(`/pt${chapterPath}`);

    await expect(page.locator("html")).toHaveAttribute("lang", "pt");
    await expect(page.getByRole("heading", { level: 1, name: chapter.title })).toBeVisible();

    const lesson = page.getByRole("main").getByRole("link", { name: written.title }).first();

    await expectHydrated(lesson);
    await lesson.click();

    await expect(page).toHaveURL(`/pt${lessonPath}`);
    await expect(page.getByRole("heading", { level: 1, name: written.title })).toBeVisible();
  });
});
