import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { makeSchool } from "./school";

const LIST = [
  "Student Name,Homeroom,DOB,Mother,Mother's phone",
  '"MOSS, Ava",6A,4/9/2015,Maya Moss,(503) 555-0123',
  '"ITO, Ben",6A,11/30/2014,Mei Ito,(503) 555-0147',
  '"REYES, Noah",Sunflowers,2/17/2014,Elena Reyes,(503) 555-0160',
].join("\n");

test("a principal opens a school no list has, brings its people, and takes them all back", async ({
  baseURL,
  context,
  page,
}) => {
  await signInNewPerson({ baseURL, context, name: "Dana Cole" });
  await page.goto("/new?name=Riverbend");

  await page.getByRole("button", { name: "My school isn’t here" }).click();

  await page
    .getByRole("textbox", { name: "What’s its full name?" })
    .fill("Riverbend Valley School");

  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Another country" }).click();

  await page.getByRole("dialog").getByRole("searchbox").fill("United States");
  await page.getByRole("radio", { exact: true, name: "United States" }).click();
  await page.getByRole("textbox", { name: "Which town is it in?" }).fill("Alder, OR");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Alder, OR")).toBeVisible();

  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("textbox", { name: "Your job at the school" }).fill("Principal");
  await page.getByRole("button", { name: "I agree" }).click();

  await page.getByRole("textbox", { name: "Names, one on each line" }).fill(LIST);
  await page.getByRole("button", { name: "Use these names" }).click();

  const add = page.getByRole("button", { name: "Add everyone" });

  await expect(add).toBeDisabled();

  await page
    .getByRole("combobox", { name: "The grade of Sunflowers" })
    .selectOption({ label: "Grade 6" });

  await add.click();

  await expect(page.getByText("We’re checking with your school")).toBeVisible();

  await page.getByRole("link", { name: "People" }).click();

  // Nobody has confirmed the school, so it keeps first names, and no family at all.
  await expect(page.getByRole("link", { name: "Noah" })).toBeVisible();
  await expect(page.getByText(/Moss|Reyes/u)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Families" })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Take it back" }).click();

  await expect(page.getByRole("heading", { name: "Nobody’s here yet" })).toBeVisible();
});

test("the office moves a child to another class, and takes it back", async ({
  baseURL,
  context,
  page,
}) => {
  const email = await signInNewPerson({ baseURL, context, name: "Rita Nunes" });

  await makeSchool({
    classes: [
      { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] },
      { grade: "6", name: "6B", students: [["Ben", "Ito"]], subjects: ["math"] },
    ],
    name: "Riverbend School",
    staff: [{ email, name: ["Rita", "Nunes"], role: "office" }],
  });

  await page.goto("/people");
  await page.getByRole("searchbox", { name: "Search by name, family or number" }).fill("ava");

  await expect(page.getByRole("link", { name: /Ben Ito/u })).toHaveCount(0);

  await page.getByRole("link", { name: /Ava Moss/u }).click();
  await page.getByRole("button", { name: "Change class" }).click();

  const sheet = page.getByRole("dialog", { name: "Change class" });
  await sheet.getByRole("combobox", { name: "Class" }).selectOption({ label: "6B" });
  await sheet.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("Ava is in 6B")).toBeVisible();
  await expect(page.getByRole("main").getByText("6B", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();

  await expect(page.getByRole("main").getByText("6B", { exact: true })).toHaveCount(0);
});
