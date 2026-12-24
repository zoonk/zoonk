import { prisma } from "@zoonk/db";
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
    prisma.member.createMany({
      data: [
        { organizationId, role: "owner", userId: account.userId },
        { organizationId, role: "member", userId: teammate.id },
      ],
    }),
  ]);

  return { cookie: account.cookies, host: `${company.organization.slug}.zoonk.app` };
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
