import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";

test("a teacher alone makes a class from first names in one box", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Teresa Orr" });

  await makeSchool({
    classes: [],
    confirmed: false,
    kind: "solo",
    name: "Teresa’s class",
    place: "ZZ",
    staff: [{ email, name: ["Teresa", "Orr"], role: "teacherAlone" }],
  });

  await page.goto("/classes");
  await page.getByRole("link", { name: "New class" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Fourth and fifth");
  await page.getByRole("button", { exact: true, name: "Grade 4" }).click();
  await page.getByRole("button", { exact: true, name: "Grade 5" }).click();
  await page.getByRole("button", { exact: true, name: "Mathematics" }).click();
  await page.getByRole("textbox", { name: "Students" }).fill("Tam\nOde Varga\nBex");

  await expect(page.getByText("3 students")).toBeVisible();
  // A family name is never kept while nobody answers for the records.
  await expect(page.getByText("Ode V.")).toBeVisible();

  // Two grades together: nobody gets the first one by themselves.
  const make = page.getByRole("button", { name: "Make the class" });

  const pick = (name: string, label: string) =>
    page.getByRole("combobox", { exact: true, name }).selectOption({ label });

  await expect(make).toBeDisabled();

  await pick("The grade of Ode V.", "Grade 5");

  await expect(make).toBeDisabled();

  await pick("Everyone with no grade yet", "Grade 4");

  await expect(page.getByRole("combobox", { name: "The grade of Ode V." })).toHaveValue("5");
  await expect(page.getByRole("combobox", { name: "The grade of Bex" })).toHaveValue("4");

  await make.click();

  await expect(
    page.getByRole("main").getByRole("link", { name: /Fourth and fifth.*3 students/u }),
  ).toBeVisible();
});

test("the office gives a class its teacher and hours, typed the way a school says them", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Rita Alvarez" });

  await makeSchool({
    classes: [SIXTH_GRADE],
    name: "Riverbend School",
    staff: [
      { email, name: ["Rita", "Alvarez"], role: "office" },
      { name: ["Grace", "Lin"], role: "teacher" },
    ],
  });

  await page.goto("/classes/new");
  await page.getByRole("textbox", { name: "Name" }).fill("6B");
  await page.getByRole("button", { exact: true, name: "Grade 6" }).click();
  await page.getByRole("button", { name: "Make the class" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "6B" })).toBeVisible();

  await page.getByRole("button", { name: /^Mathematics/u }).click();
  const hours = page.getByRole("textbox", { name: "When it meets" });
  await hours.fill("Mon and Wed after lunch");

  await expect(page.getByText("We didn’t get “after lunch”")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();

  await hours.fill("Mon and Wed at 9");
  await page.getByRole("combobox", { name: "Who teaches it" }).selectOption({ label: "Grace Lin" });
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog", { name: "Mathematics" })).toHaveCount(0);

  // Later on, the list says who teaches it, and the class says what.
  await page.goto("/classes");

  await page
    .getByRole("main")
    .getByRole("link", { name: /^6B.*Grace Lin/u })
    .click();

  await expect(page.getByRole("button", { name: /^Mathematics.*Grace Lin/u })).toBeVisible();

  // The rest of the week goes in around it, and is there the next time it opens.
  await page.getByRole("link", { name: "Timetable" }).click();

  const on = (day: string) => page.getByRole("combobox", { name: `${day} 09:00` });

  await expect(on("Wed").locator("option:checked")).toHaveText("Mathematics");

  await on("Tue").selectOption({ label: "Science" });
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: "Timetable" }).click();

  await expect(on("Tue").locator("option:checked")).toHaveText("Science");
  await expect(on("Mon").locator("option:checked")).toHaveText("Mathematics");
});
