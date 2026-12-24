import { expect, test } from "@zoonk/e2e/fixtures";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { signInTeacher } from "./teacher";

test("a principal asks how many students there are, without any model", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context, isPrincipal: true });
  await page.goto("/ask");

  await page.getByRole("button", { name: "How many students are in each grade?" }).click();

  await expect(page.getByRole("heading", { name: "3 students" })).toBeVisible();
});

test("a question goes from the box to its page in the same words", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context, isPrincipal: true });
  await page.goto("/classes");
  await expectHydrated(page.getByRole("button", { name: "Search or ask…" }));
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search or ask" }).fill("how many came to school today");

  await page
    .getByRole("group", { name: "Ask about your school" })
    .getByRole("option", { name: "how many came to school today" })
    .click();

  await expect(page.getByRole("textbox", { name: "Ask about your school" })).toHaveValue(
    "how many came to school today",
  );

  expect(page.url()).not.toContain("today");

  // No model answers in a test, and the page says so in words.
  await expect(page.getByText("That didn’t get through. Try again.")).toBeVisible();
});
