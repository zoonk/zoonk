import { expect, test } from "@zoonk/e2e/fixtures";
import { signInTeacher } from "./teacher";

test("a teacher checks both class reports without showing accounts or XP", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId } = await signInTeacher({ baseURL, context, isPrincipal: true });

  await page.goto(`/classes/${classId}/language`);
  await page.getByRole("link", { exact: true, name: "Spanish" }).click();

  await expect(page.getByRole("button", { name: /Yes, some of it/u })).toBeVisible();

  await page.goto("/classes/duolingo");

  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose the reports" }).click();

  const chooser = await choosing;

  await chooser.setFiles(
    ["Blue", "Yellow"].map((room, index) => ({
      buffer: Buffer.from(
        `Full name,Classroom,Username,Language,Time Spent Learning,Total XP,Email\n${index === 0 ? "Mia Wong" : "Sofia Silva"},${room},discardme,Spanish,1h 00m,5352,discardme@example.test`,
      ),
      mimeType: "text/csv",
      name: `${room}.csv`,
    })),
  );

  await page.getByLabel("The grade of Blue").selectOption("7");
  await page.getByLabel("The grade of Yellow").selectOption("7");

  await expect(page.getByLabel("Language for Blue")).toHaveValue("es");
  await expect(page.getByLabel("Language for Yellow")).toHaveValue("es");
  await expect(page.getByText("Nobody gets a message.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/discardme|5352/u);

  await page.getByRole("button", { name: "Add everyone" }).click();

  await expect(page.getByRole("button", { name: "The whole year" })).toBeVisible();
});
