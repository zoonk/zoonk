import { randomUUID } from "node:crypto";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { expect, test } from "./fixtures";

test("a subscriber connects a domain of their own, sees the record that proves it and takes it off", async ({
  browser,
}) => {
  const user = await createE2EUser(getBaseURL());
  const context = await browser.newContext({ storageState: user.storageState });
  const page = await context.newPage();
  const hostname = `${randomUUID()}.com`;
  const field = page.getByLabel("Use your own domain");
  const connect = page.getByRole("button", { name: "Connect" });

  await page.goto("/page/domain");

  await expect(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
  await expect(field).toBeHidden();

  await subscriptionFixture({ referenceId: user.id });
  await page.reload();
  await expectHydrated(field);
  await field.fill("ana.zoonk.me");
  await connect.click();

  await expect(page.getByText("This address can’t be used. Try another.").first()).toBeVisible();

  await field.fill(hostname);
  await connect.click();

  await expect(page.getByText(`_zoonk-challenge.${hostname}`)).toBeVisible();

  await page.getByRole("button", { name: `Disconnect ${hostname}` }).click();
  await page.getByRole("button", { exact: true, name: "Disconnect" }).click();

  await expect(field).toBeVisible();
});
