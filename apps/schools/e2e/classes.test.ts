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

  const next = page.getByRole("button", { name: "Next" });

  // Its name says its grade, and a class of two says so itself.
  await page.getByRole("textbox", { name: "What’s the class called?" }).fill("5 Elm");

  await expect(page.getByRole("combobox", { name: "Grade" })).toHaveValue("5");

  await page.getByRole("textbox", { name: "What’s the class called?" }).fill("Fourth and fifth");

  await expect(next).toBeDisabled();

  await page.getByRole("combobox", { name: "Grade" }).selectOption({ label: "Several grades" });
  await page.getByRole("button", { exact: true, name: "Grade 4" }).click();
  await page.getByRole("button", { exact: true, name: "Grade 5" }).click();
  await next.click();

  await page.getByRole("textbox", { name: "Students" }).fill("Tam\nOde Varga\nBex");

  await expect(page.getByText("3 students")).toBeVisible();

  await next.click();

  // Two grades together: nobody gets the first one by themselves.
  const pick = (name: string, label: string) =>
    page.getByRole("combobox", { exact: true, name }).selectOption({ label });

  await expect(next).toBeDisabled();

  await pick("The grade of Ode V.", "Grade 5");

  await expect(next).toBeDisabled();

  await pick("Everyone with no grade yet", "Grade 4");

  await expect(page.getByRole("combobox", { name: "The grade of Ode V." })).toHaveValue("5");
  await expect(page.getByRole("combobox", { name: "The grade of Bex" })).toHaveValue("4");

  await next.click();
  await page.getByRole("button", { name: /^Mathematics/u }).click();
  await page.getByRole("button", { name: "Make the class" }).click();

  // The class asks for what it still lacks, and has everybody in it.
  await expect(page.getByRole("heading", { level: 1, name: "Fourth and fifth" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add its hours" })).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Students" }).click();

  // A family name is never kept while nobody answers for the records.
  await expect(page.getByRole("link", { name: "Ode V." })).toBeVisible();
  await expect(page.getByRole("list", { name: "Students" }).getByRole("listitem")).toHaveCount(3);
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
  await page.getByRole("textbox", { name: "What’s the class called?" }).fill("6B");

  await expect(page.getByRole("combobox", { name: "Grade" })).toHaveValue("6");

  await page.getByRole("button", { name: "Make the class" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "6B" })).toBeVisible();

  const openSetup = async (door: string) => {
    await page.getByRole("button", { name: "Screen options" }).click();
    await page.getByRole("menuitem", { name: "Change the class" }).click();
    await page.getByRole("main").getByRole("link", { name: door }).click();
  };

  await openSetup("Subjects");
  await page.getByRole("button", { name: /^Mathematics/u }).click();
  const hours = page.getByRole("textbox", { name: "When it meets" });
  await hours.fill("Mon and Wed after lunch");

  await expect(page.getByText("We didn’t get “after lunch”")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();

  await hours.fill("Mon and Wed at 9");
  await page.getByRole("combobox", { name: "Who teaches it" }).selectOption({ label: "Grace Lin" });
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog", { name: "Mathematics" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Mathematics.*Grace Lin/u })).toBeVisible();

  // Later on, the list says who has the class.
  await page.goto("/classes");

  await page
    .getByRole("main")
    .getByRole("link", { name: /6B.*Grace Lin/u })
    .click();

  // The rest of the week goes in around it, and is there the next time it opens.
  await openSetup("Hours");

  const on = (day: string) => page.getByRole("combobox", { name: `${day} 09:00` });

  await expect(on("Wed").locator("option:checked")).toHaveText("Mathematics");

  await on("Tue").selectOption({ label: "Science" });
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("main").getByRole("link", { name: "Hours" }).click();

  await expect(on("Tue").locator("option:checked")).toHaveText("Science");
  await expect(on("Mon").locator("option:checked")).toHaveText("Mathematics");
});
