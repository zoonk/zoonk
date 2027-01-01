import { randomUUID } from "node:crypto";
import { instant } from "@next/playwright";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type Account, CURRENT, ELSEWHERE, siteAccount } from "./site-account";
import { fillRoute, siteRoutes } from "./site-routes";
import { expect, test } from "./test";
import { subscribeCompany } from "./visited-company";

const dashboardRoutes = siteRoutes.filter((route) => route.startsWith("dashboard"));
const recordRoutes = dashboardRoutes.filter((route) => /\[(?!tool)/u.test(route));

type Company = Awaited<ReturnType<typeof brandSiteFixture>>;

/** One of everything a company's team opens, all of it with the same words in its name. */
async function nameRecords({ answer, organization, problem, product }: Company, words: string) {
  const organizationId = organization.id;
  const courseId = answer.course.id;
  const [first] = answer.lessons;
  const lessonIds = answer.lessons.map(({ lesson }) => lesson.id);

  if (!first) {
    throw new Error("Expected a lesson");
  }

  const learner = await userFixture({ name: words });

  const [document, opening, fix, topic] = await Promise.all([
    db
      .insert(tables.brandDocuments)
      .values({
        organizationId,
        origin: "site",
        state: "ready",
        title: words,
        url: `https://help.${organization.domain ?? ""}`,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.brandOpenings)
      .values({ applyUrl: "https://jobs.example/1", organizationId, slug: "job", title: words })
      .returning()
      .then(foundRow),
    db
      .insert(tables.contentFixes)
      .values({
        batchId: randomUUID(),
        changes: [
          {
            fields: [{ after: words, before: "Before", field: "title" }],
            id: courseId,
            model: "Course",
            op: "set",
            roots: {},
          },
          {
            fields: [{ after: lessonIds.toReversed(), before: lessonIds, field: "lessons" }],
            id: answer.chapter.id,
            model: "Chapter",
            op: "setLessons",
            roots: {},
          },
        ],
        effects: [],
        media: [],
        organizationId,
        proposerClientId: "test",
        reason: words,
        unit: "course",
        unitId: courseId,
      })
      .returning()
      .then(foundRow),
    brandTopicFixture({ organizationId, words: { en: words } }),
    db
      .update(tables.courses)
      .set({ title: words })
      .where(eq(tables.courses.id, courseId))
      .returning()
      .then(foundRow),
    db
      .update(tables.lessons)
      .set({ title: words })
      .where(eq(tables.lessons.id, first.lesson.id))
      .returning()
      .then(foundRow),
    db
      .update(tables.brandProblems)
      .set({ title: words })
      .where(eq(tables.brandProblems.id, problem.id))
      .returning()
      .then(foundRow),
    db
      .update(tables.products)
      .set({ name: words })
      .where(eq(tables.products.id, product.id))
      .returning()
      .then(foundRow),
    db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), organizationId, userId: learner.id })
      .returning()
      .then(foundRow),
    subscribeCompany(organizationId),
  ]);

  const course = foundRow(
    await db
      .insert(tables.courses)
      .values({
        brandTopicId: topic.id,
        description: words,
        language: "en",
        normalizedTitle: words,
        organizationId,
        outlineStatus: "pending",
        slug: "on-the-page",
        title: words,
      })
      .returning(),
  );

  await db
    .insert(tables.academyCourses)
    .values({
      courseId: course.id,
      kind: "why",
      language: "en",
      position: 0,
      productId: product.id,
    });

  const making = foundRow(
    await db
      .insert(tables.brandLessonDrafts)
      .values({
        draft: {
          action: { label: "", url: "" },
          cover: null,
          kind: "why",
          language: "en",
          problemId: null,
          productId: product.id,
          screens: [
            {
              alt: "",
              frame: null,
              id: randomUUID(),
              pictureId: null,
              ring: null,
              text: words,
              type: "picture",
            },
          ],
          title: words,
        },
        organizationId,
      })
      .returning(),
  );

  await goalFixture({
    brandOpeningId: opening.id,
    organizationId,
    title: words,
    userId: learner.id,
  });

  const askId = randomUUID();

  await db
    .insert(tables.verifications)
    .values({
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      identifier: `brand-pictures:${askId}`,
      value: JSON.stringify({ organizationId, pictures: [{ id: randomUUID(), shows: words }] }),
    });

  return {
    askId,
    batchId: fix.batchId,
    courseId,
    jobId: opening.id,
    lessonId: first.lesson.id,
    makingId: making.id,
    personId: learner.id,
    problemId: problem.id,
    productId: product.id,
    sourceId: document.id,
  };
}

/** Someone who runs two companies, each with records of its own. */
async function twoCompanies() {
  const [account, here, there] = await Promise.all([
    siteAccount(),
    brandSiteFixture({ name: "Cedar School" }),
    brandSiteFixture({ name: "River School" }),
  ]);

  const [ours, theirs] = await Promise.all([
    nameRecords(here, CURRENT),
    nameRecords(there, ELSEWHERE),
    db
      .insert(tables.members)
      .values(
        [here, there].map(({ organization }) => ({
          organizationId: organization.id,
          role: "owner",
          userId: account.userId,
        })),
      ),
  ]);

  return { account, host: `${here.organization.slug}.zoonk.app`, ours, theirs };
}

test.describe("someone on the team of two companies", () => {
  let account: Account;
  let host: string;
  let ours: Record<string, string>;
  let theirs: Record<string, string>;

  test.beforeAll(async () => {
    ({ account, host, ours, theirs } = await twoCompanies());
  });

  dashboardRoutes.forEach((route) => {
    test(`reads one company's records at /${route}`, async ({ page, visitSite }) => {
      const origin = await visitSite({ cookie: account.cookies, host });
      const answer = await page.goto(`${origin}/${fillRoute(route, theirs)}`);

      expect(answer?.status()).toBeLessThan(500);
      expect(await answer?.text()).not.toContain(ELSEWHERE);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("body")).not.toContainText(ELSEWHERE);
    });
  });

  // Without this, a page that never draws its record would pass above.
  recordRoutes.forEach((route) => {
    test(`draws the company's own record at /${route}`, async ({ page, visitSite }) => {
      const origin = await visitSite({ cookie: account.cookies, host });
      const ids = route.startsWith("dashboard/lessons") ? { lessonId: ours.makingId } : ours;
      await page.goto(`${origin}/${fillRoute(route, ids)}`);

      // A full-screen page names its record in its header, outside `main`.
      await expect(page.locator("body")).toContainText(CURRENT);
    });
  });

  // A read that isn't in the link's prefetch leaves a skeleton on every press.
  [
    {
      links: ["problems", "lessons", "products", "sources", "people", "jobs", "settings"],
      page: "/dashboard",
    },
    {
      links: [
        "settings/page",
        "settings/languages",
        "settings/domain",
        "settings/team",
        "settings/ai-tools",
        "settings/billing",
        "changes",
      ],
      page: "/dashboard/settings",
    },
    { links: [""], page: "/dashboard/people" },
    { links: ["changes/[batchId]"], page: "/dashboard/changes" },
  ].forEach(({ links, page: from }) => {
    links.forEach((link) => {
      const route = ["/dashboard", link].filter(Boolean).join("/");

      test(`shows ${route} at once from ${from}`, async ({ page, visitSite }) => {
        const to = fillRoute(route, ours);
        const origin = await visitSite({ cookie: account.cookies, host });
        const prefetched = waitForFullPrefetch(page, to);
        await page.goto(`${origin}${from}`);
        const pressed = page.locator(`a[href="${to}"]:visible`).first();
        await expectHydrated(pressed);
        await prefetched;

        await instant(page, async () => {
          await pressed.click();

          await expect(page).toHaveURL(`${origin}${to}`);
          await expect(page.locator("main [data-slot=skeleton]:visible")).toHaveCount(0);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        });
      });
    });
  });

  test("downloads only this company's course", async ({ baseURL, request }) => {
    const read = (courseId: string | undefined) =>
      request.get(`${baseURL}/api/dashboard/courses/${courseId}`, {
        headers: { cookie: account.cookies, host },
      });

    const [own, other] = await Promise.all([read(ours.courseId), read(theirs.courseId)]);

    expect(await own.text()).toContain(CURRENT);
    expect(other.status()).toBe(404);
  });
});
