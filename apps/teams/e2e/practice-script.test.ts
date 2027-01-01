import { expect, test } from "@zoonk/e2e/fixtures";
import { openOwnCompany } from "./_test-utils/own-company";

test("whoever runs training changes what somebody wants, and people keep the one from before until it's ready", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const before = "A sofa with nothing wrong with it, soon.";
  const after = "A sofa with nothing wrong with it, by Thursday.";

  await page.goto(`/c/${company}/practice`);
  await page.getByText("Your driver just left me a sofa").click();
  await page.getByRole("link", { name: "Read the script" }).click();
  await page.getByRole("button", { name: `What Diane wants ${before}` }).click();

  const field = page.getByRole("dialog").getByRole("textbox", { name: "What Diane wants" });

  await expect(field).toHaveValue(before);

  await field.fill(after);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);

  await expect(
    page.getByRole("button", { name: `${after} People still have: ${before}` }),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: "It’s ready" })).toBeVisible();

  await page.getByRole("button", { name: "Undo the changes" }).click();

  await expect(page.getByRole("button", { name: `What Diane wants ${before}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "It’s ready" })).toHaveCount(0);
});
