import { randomUUID } from "node:crypto";
import { instant } from "@next/playwright";
import { prisma } from "@zoonk/db";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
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

  if (!first) {
    throw new Error("Expected a lesson");
  }

  const learner = await userFixture({ name: words });

  const [document, opening, fix, shelf] = await Promise.all([
    prisma.brandDocument.create({
      data: {
        organizationId,
        origin: "site",
        state: "ready",
        title: words,
        url: `https://help.${organization.domain ?? ""}`,
      },
    }),
    prisma.brandOpening.create({
      data: { applyUrl: "https://jobs.example/1", organizationId, slug: "job", title: words },
    }),
    prisma.contentFix.create({
      data: {
        batchId: randomUUID(),
        changes: [
          {
            fields: [{ after: words, before: "Before", field: "title" }],
            id: courseId,
            model: "Course",
            op: "set",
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
      },
    }),
    prisma.academyShelf.create({
      data: { organizationId, position: 0, titles: { create: { language: "en", title: words } } },
    }),
    prisma.course.update({ data: { title: words }, where: { id: courseId } }),
    prisma.lesson.update({ data: { title: words }, where: { id: first.lesson.id } }),
    prisma.brandProblem.update({ data: { title: words }, where: { id: problem.id } }),
    prisma.brandPerson.create({
      data: { consentedAt: new Date(), organizationId, userId: learner.id },
    }),
    subscribeCompany(organizationId),
  ]);

  await prisma.course.create({
    data: {
      academyCourse: {
        create: {
          kind: "idea",
          language: "en",
          line: words,
          plan: [{ does: null, title: words }],
          position: 0,
          productId: product.id,
          shelfId: shelf.id,
        },
      },
      language: "en",
      normalizedTitle: words,
      organizationId,
      outlineStatus: "pending",
      slug: "on-the-page",
      title: words,
    },
  });

  await goalFixture({
    brandOpeningId: opening.id,
    organizationId,
    title: words,
    userId: learner.id,
  });

  return {
    batchId: fix.batchId,
    courseId,
    jobId: opening.id,
    lessonId: first.lesson.id,
    personId: learner.id,
    problemId: problem.id,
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
    prisma.member.createMany({
      data: [here, there].map(({ organization }) => ({
        organizationId: organization.id,
        role: "owner" as const,
        userId: account.userId,
      })),
    }),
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
      await page.goto(`${origin}/${fillRoute(route, ours)}`);

      // A full-screen page names its record in its header, outside `main`.
      await expect(page.locator("body")).toContainText(CURRENT);
    });
  });

  // A read that isn't in the link's prefetch leaves a skeleton on every press.
  [
    { links: ["problems", "courses", "sources", "people", "jobs", "settings"], page: "/dashboard" },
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
  ].forEach(({ links, page: from }) => {
    links.forEach((link) => {
      const to = ["/dashboard", link].filter(Boolean).join("/");

      test(`shows ${to} at once from ${from}`, async ({ page, visitSite }) => {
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
