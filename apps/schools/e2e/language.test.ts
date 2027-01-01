import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { writeDuolingoReport } from "../../../packages/core/src/schools/imports/_test-utils/duolingo-report";
import { signInNewPerson } from "./account";
import { makeSchool, makeSpaceAlone } from "./school";
import { signInTeacher } from "./teacher";

/** Names a teacher gives a class, each of which says something else to whoever guesses. */
const REPORTS = [
  { language: "Spanish", names: ["Mia Wong", "Leo Park"], room: "3rd Period Spanish" },
  { language: "English", names: ["Ana Lopez", "Sofia07"], room: "ESL 3" },
  { language: "Spanish", names: ["Ben Ito", "Zoe Hall"], room: "Spanish 1 AM" },
  { language: "Spanish", names: ["Kai Reed", "Ivy Cole"], room: "Group A" },
];

async function chooseReports(page: Page) {
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose the reports" }).click();

  const chooser = await choosing;

  await chooser.setFiles(
    REPORTS.map((report) => ({
      buffer: Buffer.from(writeDuolingoReport(report)),
      mimeType: "text/csv",
      name: `${report.room}.csv`,
    })),
  );
}

test("a teacher alone moves four classes from Duolingo and finds every student", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Teresa Orr" });

  await makeSpaceAlone({ email });

  await page.goto("/classes/duolingo");
  await chooseReports(page);

  // The first answer is the other classes' too, until somebody changes one.
  await page.getByLabel("The grade of ESL 3").selectOption("7");

  await expect(page.getByLabel("The grade of Group A")).toHaveValue("7");

  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Nobody gets a message.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/discardme|5352/u);
  await expect(page.getByLabel("Language for 3rd Period Spanish")).toHaveValue("es");
  await expect(page.getByLabel("The grade of 3rd Period Spanish")).toHaveValue("7");

  // A made-up name and English in a school that teaches in English are the two things only a teacher knows.
  const add = page.getByRole("button", { name: "Add everyone" });

  await expect(add).toBeDisabled();

  await page.getByLabel("What ESL 3 reads at home").selectOption({ label: "Portuguese" });

  await expect(page.getByText("ESL 3, line 3")).toBeVisible();

  await page.getByLabel("The full name on line 3").fill("Sofia");
  await page.getByRole("button", { name: "Save" }).click();
  await add.click();

  await expect(page.getByRole("heading", { name: "Your classes are here" })).toBeVisible();

  for (const { names, room } of REPORTS) {
    // oxlint-disable no-await-in-loop -- One page after another.
    await page.goto("/classes");
    await page.getByRole("main").getByRole("link", { name: room }).first().click();

    await expect(page.getByRole("heading", { level: 1, name: room })).toBeVisible();

    await page.getByRole("main").getByRole("link", { name: "Students" }).click();
    const students = page.getByRole("list", { name: "Students" });

    await expect(students.getByRole("listitem")).toHaveCount(names.length);

    for (const name of names) {
      const [first = ""] = name.replace("07", "").split(" ");

      await expect(students.getByRole("link", { name: first })).toBeVisible();
    }
    // oxlint-enable no-await-in-loop
  }
});

test("a teacher who can't bring classes reads whom to ask before choosing a file", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Grace Lin" });

  await makeSchool({
    classes: [{ grade: "7", name: "7A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    name: "Riverbend School",
    staff: [
      { name: ["Rita", "Alves"], role: "office" },
      { name: ["Dana", "Cole"], role: "principal" },
      { email, name: ["Grace", "Lin"], place: { inClass: "7A" }, role: "teacher" },
    ],
  });

  await page.goto("/classes/duolingo");

  await expect(
    page.getByText(
      "Ask Dana Cole or Rita Alves to bring them here. Give them each class’s report.",
    ),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: "Choose the reports" })).toHaveCount(0);
});

test("a class learns English where its school teaches in English, from what it reads at home", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId } = await signInTeacher({ baseURL, context, isPrincipal: true });

  await page.goto(`/classes/${classId}/language`);
  await page.getByRole("link", { exact: true, name: "English" }).click();

  await expect(page.getByRole("heading", { name: "What do they read at home?" })).toBeVisible();
  await expect(page.getByRole("link", { exact: true, name: "English" })).toHaveCount(0);

  await page.getByRole("link", { exact: true, name: "Spanish" }).click();
  await page.getByRole("button", { name: "No, it’s new" }).click();

  await expect(page.getByText("How many minutes a week?")).toBeVisible();
});
