import { type BrowserContext } from "@playwright/test";
import { foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInStudent } from "./student";
import { signInTeacher } from "./teacher";

test("what a student hands in reaches the teacher, whose words come back", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context, students: 1 });
  const { personId = "" } = enrollments[0] ?? {};

  await page.goto(`/classes/${classId}`);
  await page.getByRole("link", { name: "Give work" }).click();
  await page.getByRole("link", { name: "Something to hand in" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill("A plant in the dark");
  await page.getByRole("button", { name: "Any day" }).click();
  await page.getByRole("button", { name: "Give it" }).click();

  await expect(page.getByRole("link", { name: "A plant in the dark" })).toBeVisible();

  const tablet = await browser.newContext({ baseURL });
  await signInStudent({ baseURL, context: tablet, personId, schoolId });
  const student = await tablet.newPage();

  await student.goto("/today");
  await student.getByRole("link", { name: "Start" }).click();
  await student.getByRole("textbox", { name: "Your answer" }).fill("It went pale and fell over.");

  const uploads: boolean[] = [];

  await student.route("**/api/work-files/new", async (route) => {
    uploads.push(route.request().postDataBuffer()?.includes('filename="apple-icon.') ?? false);
    await route.fulfill({ status: 500 });
  });

  await student.getByLabel("Add a photo").setInputFiles("src/app/apple-icon.png");
  const retry = student.getByRole("button", { name: "Try again" });

  await expect(student.getByRole("img", { name: "apple-icon.png" })).toBeVisible();

  const handIn = student.getByRole("button", { name: "Hand it in" });

  await expect(handIn).toBeDisabled();

  await Promise.all([student.waitForResponse("**/api/work-files/new"), retry.click()]);

  await expect(retry).toBeVisible();
  expect(uploads).toEqual([true, true]);

  await student.getByRole("button", { name: "Remove apple-icon.png" }).click();
  await handIn.click();

  await expect(student.getByText("Your teacher has it")).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: "A plant in the dark" }).click();
  await page.getByRole("link", { exact: true, name: "Check 1" }).click();

  await expect(page.getByText("It went pale and fell over.")).toBeVisible();

  await page.getByRole("textbox", { name: "Words for Student 1" }).fill("Why do you think so?");
  await page.getByRole("button", { name: "Another try" }).click();
  await page.getByRole("link", { name: "Done" }).click();

  await student.goto("/today");
  await student.getByRole("link", { name: "Start" }).click();

  await expect(student.getByText("Why do you think so?")).toBeVisible();

  await expect(student.getByRole("textbox", { name: "Your answer" })).toHaveValue(
    "It went pale and fell over.",
  );

  await tablet.close();
});

test("an essay goes on from one device to another, and neither loses a word", async ({
  baseURL,
  browser,
  context,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context, students: 1 });
  const { personId = "" } = enrollments[0] ?? {};

  const assignmentId = await asSchool(schoolId, async (client) => {
    const { id: classSubjectId } = foundRow(
      await client.query.classSubjects.findFirst({ where: { classId } }),
    );

    const teacher = foundRow(
      await client.query.schoolPeople.findFirst({ where: { givenName: "Grace" } }),
    );

    const { id } = foundRow(
      await client
        .insert(tables.assignments)
        .values({
          classId,
          classSubjectId,
          content: { accepts: ["text"], prompt: "Where does the rain go?" },
          givenById: teacher.id,
          kind: "file",
          title: "Rain",
        })
        .returning(),
    );

    return id;
  });

  const [atSchool, atHome] = [
    await browser.newContext({ baseURL }),
    await browser.newContext({ baseURL }),
  ];

  await signInStudent({ baseURL, context: atSchool, personId, schoolId });
  await atHome.addCookies(await atSchool.cookies());

  const open = async (device: BrowserContext) => {
    const page = await device.newPage();
    await page.goto(`/work/${assignmentId}`);
    return { box: page.getByRole("textbox", { name: "Your answer" }), page };
  };

  type Device = Awaited<ReturnType<typeof open>>;

  const goOn = async ({ box, page }: Device, words: string) => {
    const saved = page.waitForResponse("**/api/student-work/keepDraft");
    await box.pressSequentially(words);
    await saved;
  };

  const write = async (device: Device, words: string) => {
    // A caret placed while the page still arrives is lost when the box shows, so it's pressed first.
    await device.box.click();

    await device.box.evaluate((field: HTMLTextAreaElement) =>
      field.setSelectionRange(field.value.length, field.value.length),
    );

    await goOn(device, words);
  };

  const computer = await open(atSchool);
  await write(computer, "Rain falls.");
  const phone = await open(atHome);

  await expect(phone.box).toHaveValue("Rain falls.");

  await write(phone, " It runs to the sea.");
  await write(computer, " The sun comes back.");
  const both = "Rain falls. It runs to the sea.\n\nThe sun comes back.";

  await expect(computer.box).toHaveValue(both);

  // They go on where they were, with no press in between.
  await goOn(computer, " So it starts again.");

  await expect(computer.box).toHaveValue(`${both} So it starts again.`);

  // The phone still shows less, so it shows all of it before anything goes to the teacher.
  const handIn = phone.page.getByRole("button", { name: "Hand it in" });
  await handIn.click();

  await expect(phone.box).toHaveValue(`${both} So it starts again.`);

  await handIn.click();

  await expect(phone.page.getByText("Your teacher has it")).toBeVisible();

  await write(computer, " Oh.");

  await expect(computer.page.getByText("Your teacher has it")).toBeVisible();

  await computer.page.getByRole("button", { name: "Change it" }).click();

  await expect(computer.box).toHaveValue(`${both} So it starts again. Oh.`);

  await atSchool.close();
  await atHome.close();
});

test("a student who asks for someone sees they know, and that person sees who asked", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { enrollments, schoolId } = await signInTeacher({ baseURL, context, students: 1 });
  const { personId = "" } = enrollments[0] ?? {};

  const tablet = await browser.newContext({ baseURL });
  await signInStudent({ baseURL, context: tablet, personId, schoolId });
  const student = await tablet.newPage();
  await student.goto("/talk");
  await student.getByRole("button", { name: /find me/u }).click();

  await expect(student.getByRole("status")).toContainText("Grace");

  await page.goto("/today");
  await page.getByRole("link", { name: "See who" }).click();
  await page.getByRole("button", { name: "I’m going" }).click();
  await student.reload();

  await expect(student.getByText("Grace is coming to find you")).toBeVisible();

  await page.getByRole("button", { name: "We talked" }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await tablet.close();
});
