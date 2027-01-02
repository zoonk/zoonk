import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { makeSchool } from "./school";

test("a coordinator adds two strike days and takes them back", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Ivo Sampaio" });

  await makeSchool({
    classes: [{ grade: "6", name: "6º A", students: [["Lia", "Fontes"]], subjects: ["math"] }],
    name: "Escola Jardim das Águas",
    place: "BR",
    staff: [{ email, name: ["Ivo", "Sampaio"], role: "coordinator" }],
    timeZone: "America/Sao_Paulo",
    year: 2027,
  });

  await page.goto("/settings");
  await page.getByRole("main").getByRole("link", { exact: true, name: "School year" }).click();

  await page.getByRole("link", { name: /Days without class/u }).click();

  // 224 days, counted apart from our code against the law's 200.
  await expect(page.getByText("224 days").filter({ visible: true })).toBeVisible();

  await page.getByRole("button", { name: "Add a day" }).click();
  await page.getByRole("textbox", { name: "What is it?" }).fill("Strike");
  await page.getByLabel("Starts", { exact: true }).fill("2027-05-11");
  await page.getByLabel("Ends", { exact: true }).fill("2027-05-12");
  await page.getByRole("button", { exact: true, name: "Add" }).click();

  await expect(page.getByText("222 days").filter({ visible: true })).toBeVisible();

  await page.getByRole("button", { name: "Remove Strike" }).click();

  await expect(page.getByText("224 days").filter({ visible: true })).toBeVisible();
});

test("changing what a mark needs says what it does to marks already given", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });

  await makeSchool({
    classes: [
      {
        grade: "6",
        name: "6A",
        students: [
          ["Ava", "Moss"],
          ["Ben", "Ito"],
          ["Caleb", "Reid"],
        ],
        subjects: ["math"],
      },
    ],
    life: [{ className: "6A", subject: "math" }],
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }],
  });

  await page.goto("/settings/grading");
  await page.getByRole("tab", { name: /^Grade 6 .+Grade 8$/u }).click();
  await page.getByRole("button", { name: /^In each subject/u }).click();
  await page.getByRole("textbox", { name: "To pass" }).fill("99");
  await page.getByRole("button", { name: "Save" }).click();

  const question = page.getByRole("alertdialog", { name: "Change grades already given?" });

  await expect(question.getByText(/won’t anymore/u)).toBeVisible();

  await question.getByRole("button", { name: "Change them" }).click();

  await expect(page.getByRole("button", { name: /^In each subject 99 or more/u })).toBeVisible();
});
