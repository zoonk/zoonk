import { prisma } from "@zoonk/db";
import { siteAccount } from "./site-account";
import { expect, test } from "./test";

test("someone on a company's site opens a job, and only an open one offers a plan", async ({
  page,
  visitSite,
}) => {
  const account = await siteAccount();
  const { organizationId } = account.site;

  await prisma.brandOpening.createMany({
    data: [
      { asks: { en: ["Repair brakes"] }, slug: "mechanic", title: "Workshop Mechanic" },
      { slug: "buyer", status: "closed" as const, title: "Parts Buyer" },
    ].map((opening) => ({ ...opening, applyUrl: "https://halden.com/apply", organizationId })),
  });

  await prisma.brandSite.update({ data: { paysJobPrep: true }, where: { organizationId } });

  const origin = await visitSite({ cookie: account.cookies, host: account.subdomain });
  await page.goto(`${origin}/jobs`);

  await expect(page.getByRole("link", { name: "Parts Buyer" })).toHaveCount(0);

  await page.getByRole("link", { name: "Workshop Mechanic" }).click();

  await expect(page.getByRole("heading", { name: "Workshop Mechanic" })).toBeVisible();
  await expect(page.getByText("Repair brakes")).toBeVisible();

  // Three goals at once is the most without a subscription, and only a pause makes room.
  await page.getByRole("button", { name: "Prepare for it" }).click();

  await expect(page.getByText("That’s all the goals you can study at once")).toBeVisible();

  await prisma.goal.updateMany({
    data: { status: "paused" },
    where: { id: { in: account.outside } },
  });

  await page.getByRole("button", { name: "Prepare for it" }).click();
  await page.waitForURL(`${origin}/today`);

  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  const goal = await prisma.goal.findFirst({
    where: { brandOpening: { slug: "mechanic" }, organizationId },
  });

  expect(goal?.title).toBe("Workshop Mechanic");

  await page.goto(`${origin}/jobs/buyer`);

  await expect(page.getByText("This job is closed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare for it" })).toHaveCount(0);

  await page.getByRole("link", { name: "See open jobs" }).click();

  await expect(page.getByRole("link", { name: "Workshop Mechanic" })).toBeVisible();
});
