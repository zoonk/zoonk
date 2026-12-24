import { countRows, found, prisma } from "@zoonk/db";
import { planFixture } from "@zoonk/testing/fixtures/goals";
import { SITE_URL } from "@zoonk/utils/url";
import { siteAccount } from "./site-account";
import { expect, test } from "./test";

/** Less than the subscription, so the company's month has no room for anyone's next lesson. */
const FULL_LIMIT_MICROS = 1_000_000n;

/** Someone who already studies three goals at once, the most without a subscription, and two jobs. */
async function applicant({
  isFull = false,
  paysJobPrep,
}: {
  isFull?: boolean;
  paysJobPrep: boolean;
}) {
  const account = await siteAccount();
  const { organizationId } = account.site;

  await Promise.all([
    found(
      prisma.orm.public.BrandSite.where({ organizationId }).updateAll({
        monthlyLimitMicros: isFull ? FULL_LIMIT_MICROS : null,
        paysJobPrep,
      }),
    ),
    prisma.orm.public.BrandOpening.createAndCount(
      [
        { asks: { en: ["Repair brakes"] }, slug: "mechanic", title: "Workshop Mechanic" },
        { slug: "buyer", status: "closed" as const, title: "Parts Buyer" },
      ].map((opening) => ({
        ...opening,
        applyUrl: "https://halden.example/apply",
        organizationId,
      })),
    ),
  ]);

  return { ...account, organizationId };
}

function countPlans(organizationId: string) {
  return countRows(
    prisma.orm.public.Goal.where({ organizationId }).where((row) =>
      row.brandOpening.some({ slug: "mechanic" }),
    ),
  );
}

test("a company that pays gives anyone the plan for its open job, on its own site", async ({
  page,
  visitSite,
}) => {
  const { cookies, organizationId, subdomain } = await applicant({ paysJobPrep: true });
  const origin = await visitSite({ cookie: cookies, host: subdomain });
  await page.goto(`${origin}/jobs`);

  await expect(page.getByRole("link", { name: "Parts Buyer" })).toHaveCount(0);

  await page.getByRole("link", { name: "Workshop Mechanic" }).click();

  await expect(page.getByRole("heading", { name: "Workshop Mechanic" })).toBeVisible();
  await expect(page.getByText("Repair brakes")).toBeVisible();

  await page.getByRole("button", { name: "Prepare for it" }).click();
  await page.waitForURL(`${origin}/today`);

  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  expect(await countPlans(organizationId)).toBe(1);

  await page.goto(`${origin}/jobs/buyer`);

  await expect(page.getByText("This job is closed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare for it" })).toHaveCount(0);

  await page.getByRole("link", { name: "See open jobs" }).click();

  await expect(page.getByRole("link", { name: "Workshop Mechanic" })).toBeVisible();
});

test("a job's finished plan can be started from the Plan tab, not only from Today", async ({
  page,
  visitSite,
}) => {
  const { cookies, ids, organizationId, subdomain } = await applicant({ paysJobPrep: true });
  const origin = await visitSite({ cookie: cookies, host: subdomain });
  await page.goto(`${origin}/jobs/mechanic`);
  await page.getByRole("button", { name: "Prepare for it" }).click();
  await page.waitForURL(`${origin}/today`);

  const goal = await prisma.orm.public.Goal.where({ organizationId })
    .where((row) => row.brandOpening.some({ slug: "mechanic" }))
    .firstOrThrow();

  // The written plan stands in for the one its run would fill.
  await found(prisma.orm.public.Plan.where({ goalId: goal.id }).deleteAll());

  await planFixture({
    generatedAt: new Date(),
    goalId: goal.id,
    items: [{ chapterId: ids.chapterId, kind: "lesson", lessonId: ids.lessonId }],
  });

  await page.goto(`${origin}/plan`);

  await expect(page.getByRole("heading", { name: "Your plan is ready" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue setup" })).toHaveCount(0);
});

test("once the company's month is full, someone with three goals reads what makes room", async ({
  page,
  visitSite,
}) => {
  const account = await applicant({ isFull: true, paysJobPrep: true });
  const { organizationId, outside } = account;
  const origin = await visitSite({ cookie: account.cookies, host: account.subdomain });
  await page.goto(`${origin}/jobs/mechanic`);
  await page.getByRole("button", { name: "Prepare for it" }).click();

  await expect(page.getByText("That’s all the goals you can study at once")).toBeVisible();

  // This site shows only this company's plans, and the ones to pause are on zoonk.com.
  await expect(page.getByRole("link", { name: "See plan" })).toHaveAttribute(
    "href",
    `${SITE_URL}/plan`,
  );

  expect(await countPlans(organizationId)).toBe(0);

  await prisma.orm.public.Goal.where((row) => row.id.in(outside)).updateAndCount({
    status: "paused",
  });

  await page.getByRole("button", { name: "Prepare for it" }).click();
  await page.waitForURL(`${origin}/today`);

  expect(await countPlans(organizationId)).toBe(1);
});

test("a company that doesn't pay for job plans leaves them to the person's own subscription", async ({
  page,
  visitSite,
}) => {
  const { cookies, organizationId, subdomain } = await applicant({ paysJobPrep: false });
  const origin = await visitSite({ cookie: cookies, host: subdomain });
  await page.goto(`${origin}/jobs/mechanic`);
  await page.getByRole("button", { name: "Prepare for it" }).click();

  await expect(page.getByText("Subscribe to prepare for this job.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
  expect(await countPlans(organizationId)).toBe(0);
});
