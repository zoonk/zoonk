import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { sofaArrivedTorn } from "../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";

test.use({ viewport: { height: 844, width: 390 } });

/** What the company sees of them, once, before the first practice. */
async function readNotice(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Got it" }).click();
}

test("two colleagues practice on two phones: one shows a code, and the other lands on the other side", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const { company } = await openShop({ baseURL, lead: context, worker: phone });

  const { organizationId } = await prisma.teamsCompany.findFirstOrThrow({
    where: { address: company },
  });

  const { title } = sofaArrivedTorn.page;

  await prisma.teamsSituation.create({
    data: {
      channels: ["phone", "chat"],
      isOpen: true,
      language: "en",
      organizationId,
      page: sofaArrivedTorn.page,
      state: "ready",
      title,
    },
  });

  await page.goto(`/c/${company}/practice`);
  await page.getByRole("link", { name: "Practice with a colleague" }).click();
  await readNotice(page);
  await page.getByRole("link", { name: title }).click();
  await page.getByRole("button", { name: "Yourself" }).click();

  await expect(page.getByRole("heading", { name: "Your colleague scans this" })).toBeVisible();

  const shown = await page.getByText(/^\d{3} \d{3}$/u).textContent();
  const code = (shown ?? "").replace(" ", "");

  // Typed instead of scanned, from the same row on their own phone.
  const other = await phone.newPage();
  await other.goto(`/c/${company}/practice/together`);
  await readNotice(other);
  await other.getByRole("button", { name: "I have a code" }).click();
  await other.getByRole("textbox").fill(code);

  // What Diane wants and hides is there to read before anybody starts.
  await expect(other.getByRole("heading", { name: "You’re Diane" })).toBeVisible();
  await expect(other.getByText("You say it only if they ask")).toBeVisible();

  await other.getByRole("button", { name: "Start" }).click();

  await expect(other.getByText("Don’t show Lena")).toBeVisible();

  // The first phone moves on by itself.
  await expect(page.getByText("Omar plays Diane")).toBeVisible();
  await expect(page.getByText("You say it only if they ask")).toBeHidden();

  await other.getByRole("button", { name: "Hang up" }).click();
  await page.getByRole("button", { name: "We’re done" }).click();

  await expect(page).toHaveURL(new RegExp(`/c/${company}/practice$`, "u"));

  await phone.close();
});
