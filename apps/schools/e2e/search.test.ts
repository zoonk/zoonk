import { expect, test } from "@zoonk/e2e/fixtures";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { signInTeacher } from "./teacher";

test("a principal finds a student from any page without the mouse", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context, isPrincipal: true });
  await page.goto("/settings");

  // The page shows before its scripts hear a key.
  await expectHydrated(page.getByRole("button", { name: "Search or ask…" }));

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search or ask" }).fill("student 2");

  await expect(page.getByRole("option", { name: "Student 2" })).toBeVisible();

  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Student 2" })).toBeVisible();
});

test("what nobody can do here goes to our team in the same words", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context });
  await page.goto("/classes");
  await page.getByRole("button", { name: "Search or ask…" }).click();
  await page.getByRole("combobox", { name: "Search or ask" }).fill("the projector is broken");

  const ours = page.getByRole("group", { name: "Ask the Zoonk team" });
  await ours.getByRole("option", { name: "the projector is broken" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();

  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
    "the projector is broken",
  );

  expect(page.url()).not.toContain("projector");
});

test("a word the app never says still leads to the page it's about", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context });
  await page.goto("/classes");
  await page.getByRole("button", { name: "Search or ask…" }).click();

  const box = page.getByRole("combobox", { name: "Search or ask" });
  await box.fill("marks");

  await expect(page.getByRole("option", { name: /^Grades/u })).toBeVisible();

  await box.fill("class plan");

  await expect(page.getByRole("option", { name: /^Plan/u }).first()).toBeVisible();

  await box.fill("sign in");

  await expect(page.getByRole("option", { name: /^How students log in/u })).toBeVisible();
});
