import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

test.use({ viewport: { height: 844, width: 390 } });

test("somebody opens a company from the first page, and a colleague comes in by a link", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await signInNewPerson({ baseURL, context, name: "Maya Torres" });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Our team needs" }).fill("to calm angry customers");
  await page.getByRole("button", { name: "See it" }).click();

  // A site that doesn't answer still names the company.
  await page.getByRole("textbox").fill(`finch-${uniqueTag()}.invalid`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Looks right" }).click();

  await expect(page.getByRole("heading", { name: "Bring your people" })).toBeVisible();

  await page.getByRole("link", { name: "Later" }).click();

  const title = page.getByRole("heading", { level: 1, name: /is open$/u });

  await expect(title).toBeVisible();

  await expect(
    page.getByRole("heading", { name: "Your team needs to calm angry customers" }),
  ).toBeVisible();

  const address = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  const name = await title.innerText();
  await startPaying(name.replace(/ is open$/u, ""));

  await page.goto(`/c/${address}/people/link`);
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = await page.getByText(/\/j\//u).innerText();

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  await signInNewPerson({ baseURL, context: phone, name: "Noah Reyes" });
  const colleague = await phone.newPage();
  await colleague.goto(new URL(/https?:\/\/\S+/u.exec(link)?.[0] ?? "").pathname);
  await colleague.getByRole("button", { name: "Ask to join" }).click();

  await expect(colleague).toHaveURL(/\/waiting/u);

  await page.goto(`/c/${address}/people`);
  await page.getByRole("link", { name: "Noah Reyes wants to join" }).click();
  await page.getByRole("button", { name: "Let them in" }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Maya Torres/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah Reyes/u })).toBeVisible();

  await colleague.goto(`/c/${address}`);

  await expect(colleague.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  // Whoever runs it is the only one who sees the list.
  await expect(colleague.getByRole("link", { name: "People" })).toHaveCount(0);
});
