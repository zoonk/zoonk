import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { siteAccount } from "./site-account";
import { expect, test } from "./test";
import { subscribeCompany } from "./visited-company";

async function companyWithTeammate() {
  const [account, company, teammate] = await Promise.all([
    siteAccount(),
    brandSiteFixture(),
    userFixture({ name: "Leo Prado" }),
  ]);

  const organizationId = company.organization.id;

  await Promise.all([
    subscribeCompany(organizationId),
    db.insert(tables.members).values([
      { organizationId, role: "owner", userId: account.userId },
      { organizationId, role: "member", userId: teammate.id },
    ]),
  ]);

  const { slug } = company.organization;
  return { cookie: account.cookies, host: `${slug}.zoonk.app`, organizationId, slug };
}

// Safari and Firefox cut an action's answer off as the page leaves. When it held the page drawn
// again, they showed an error page in its place (Chromium waits, so this reads the answer itself).
test("a press that leaves for zoonk.com sends no page to cut off", async ({ page, visitSite }) => {
  const origin = await visitSite(await companyWithTeammate());
  await page.route("**/approve/**", (route) => route.fulfill({ body: "Approve", status: 200 }));
  await page.goto(`${origin}/dashboard/settings/team`);
  await page.getByRole("button", { name: "Change Leo Prado" }).click();

  const answering = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("menuitem", { name: /Make Owner/u }).click();
  const answer = await answering;

  expect(answer.headers()["x-action-redirect"]).toContain("/approve/");
  expect(answer.headers()["x-action-revalidated"]).toBeUndefined();

  await page.waitForURL("**/approve/**");
});

test("saving another address opens the page there at once, with no page to cut off", async ({
  page,
  visitSite,
}) => {
  const { organizationId, slug, ...visit } = await companyWithTeammate();
  const picked = `${slug}-days`;
  // One it had before is its own to take back, so nothing asks a model about it.
  await db.insert(tables.brandPastAddresses).values({ organizationId, slug: picked });

  const origin = await visitSite(visit);
  const next = `https://${picked}.zoonk.app/login?next=%2Fdashboard%2Fsettings%2Fdomain`;
  await page.route(next, (route) => route.fulfill({ body: "Logging in", status: 200 }));
  await page.goto(`${origin}/dashboard/settings/domain`);
  await page.getByRole("textbox", { name: "Your page’s address" }).fill(picked);
  const save = page.getByRole("button", { name: "Save" });

  await expect(save).toBeEnabled();

  const answering = page.waitForResponse((response) => response.request().method() === "POST");
  await save.click();
  const answer = await answering;

  expect(answer.headers()["x-action-redirect"]).toContain(next);
  expect(answer.headers()["content-type"] ?? "").not.toContain("text/x-component");

  await page.waitForURL(next);

  await expect(
    db.query.organizations.findFirst({ where: { id: organizationId } }).then(foundRow),
  ).resolves.toMatchObject({ slug: picked });
});
