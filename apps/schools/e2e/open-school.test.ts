import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";

const LIST = [
  "Student Name,Homeroom,DOB,Mother,Mother's phone,Language",
  '"MOSS, Ava",6A,4/9/2015,Maya Moss,(503) 555-0123,Spanish',
  '"ITO, Ben",6A,11/30/2014,Mei Ito,(503) 555-0147,Spanish',
  '"REYES, Noah",Sunflowers,2/17/2014,Elena Reyes,(503) 555-0160,Spanish',
].join("\n");

test("a principal opens a school no list has, brings its people, and takes them all back", async ({
  baseURL,
  context,
  page,
}) => {
  await signInNewPerson({ baseURL, context, name: "Dana Cole" });
  await page.goto("/new?name=Riverbend+Valley+School");

  // No list has it, so what they typed on the page before isn't asked again.
  await page.getByRole("button", { exact: true, name: "A school" }).click();

  await expect(page.getByRole("button", { name: "United States" })).toBeVisible();

  await page.getByRole("textbox", { name: "Which town is it in?" }).fill("Alder, OR");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Alder, OR")).toBeVisible();

  await page.getByRole("button", { name: "Looks right" }).click();

  await page.getByRole("button", { name: "Type or paste names" }).click();
  await page.getByRole("textbox", { name: "Names, one on each line" }).fill(LIST);
  await page.getByRole("button", { name: "Use these names" }).click();

  const add = page.getByRole("button", { name: "Add everyone" });

  // Each thing the list doesn't say is a page of its own.
  await expect(
    page.getByRole("heading", { name: "What does “Language” mean here?" }),
  ).toBeVisible();

  await expect(add).toHaveCount(0);

  await page.getByRole("button", { name: "They’re learning it" }).click();

  await expect(page.getByRole("heading", { name: "Which grade is Sunflowers?" })).toBeVisible();
  await expect(add).toHaveCount(0);

  await page
    .getByRole("combobox", { name: "The grade of Sunflowers" })
    .selectOption({ label: "Grade 6" });

  await page.getByRole("button", { name: "Continue" }).click();
  await add.click();

  await page.getByRole("link", { name: /^Confirm your school/u }).click();
  await page.getByRole("button", { exact: true, name: "I do" }).click();
  await page.getByRole("button", { name: "I agree" }).click();

  await expect(page.getByText("We’re checking with your school")).toBeVisible();

  await page.getByRole("link", { exact: true, name: "School" }).click();

  // Nobody has confirmed the school, so it keeps first names, and no family at all.
  const main = page.getByRole("main");

  await expect(main.getByRole("link", { name: /^Classes/u })).toBeVisible();
  await expect(main.getByRole("link", { name: /^Families/u })).toHaveCount(0);

  await main.getByRole("link", { name: /^Students/u }).click();
  await main.getByRole("link", { name: "Sunflowers" }).click();

  await expect(main.getByRole("link", { name: "Noah" })).toBeVisible();
  await expect(page.getByText(/Moss|Reyes/u)).toHaveCount(0);

  await page.goto("/people/add");
  await page.getByRole("button", { name: "Take the last list back" }).click();
  await page.getByRole("button", { name: "Take it back" }).click();

  await expect(page.getByText("Taken back")).toBeVisible();

  await page.goto("/people");

  await expect(page.getByRole("heading", { name: "Bring your students" })).toBeVisible();
});

test("the office answers what a list doesn't say, one page at a time, before it reads the list", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Rita Nunes" });

  const schoolId = await makeSchool({
    classes: [SIXTH_GRADE],
    name: "Riverbend School",
    staff: [{ email, name: ["Rita", "Nunes"], role: "office" }],
  });

  const list = [
    "Student Name,Homeroom,DOB",
    '"KHAN, Zoya",6A,4/9/2015',
    '"KHAN, Zoya",6A,',
    '"PARK, Leo",6B,31/31/2015',
    "Sofia2007,6B,",
  ];

  await page.goto(`/setup/${schoolId}/people`);
  await page.getByRole("button", { name: "Type or paste names" }).click();
  await page.getByRole("textbox", { name: "Names, one on each line" }).fill(list.join("\n"));
  await page.getByRole("button", { name: "Use these names" }).click();

  const go = page.getByRole("button", { name: "Continue" });

  await page.getByRole("textbox", { name: "What’s Sofia2007’s name?" }).fill("Sofia Reyes");
  await go.click();

  await expect(page.getByRole("heading", { name: /^When was .*Leo.* born\?$/u })).toBeVisible();

  await page.getByLabel(/^When .*Leo.* was born$/u).fill("2015-03-31");
  await go.click();

  await expect(page.getByRole("heading", { name: "Are these the same person?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Yes" }).click();

  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Leo, Sofia")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add everyone" })).toBeEnabled();
});

test("the office moves a child to another class, and takes it back", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Rita Nunes" });

  await makeSchool({
    classes: [
      SIXTH_GRADE,
      { grade: "6", name: "6B", students: [["Ben", "Ito"]], subjects: ["math"] },
    ],
    name: "Riverbend School",
    staff: [{ email, name: ["Rita", "Nunes"], role: "office" }],
  });

  await page.goto("/people/students");

  await expect(page.getByRole("link", { name: /Ben Ito/u })).toHaveCount(0);

  await page.getByRole("link", { name: /Ava Moss/u }).click();
  await page.getByRole("button", { name: "Screen options" }).click();
  await page.getByRole("menuitem", { name: "Change class" }).click();

  const sheet = page.getByRole("dialog", { name: "Change class" });
  await sheet.getByRole("combobox", { name: "Class" }).selectOption({ label: "6B" });
  await sheet.getByRole("button", { name: "Save" }).click();

  // The list they came from stays in the page, out of sight, with a circle of every class.
  const placed = page.getByRole("main").getByText("6B", { exact: true }).filter({ visible: true });

  await expect(page.getByText("Ava is in class 6B")).toBeVisible();
  await expect(placed.first()).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();

  await expect(placed).toHaveCount(0);
});
