import { type BrowserContext } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { wheelQuestion } from "../../../packages/core/src/schools/_test-utils/wheel-question";
import { FIRST_VERSION } from "../../../packages/core/src/schools/work/assignment-content";
import { toJson } from "../../../packages/core/src/schools/work/to-json";
import { openTablet, startWork } from "./student";
import { giveForAnyDay, giveWork, signInTeacher } from "./teacher";

test("what a student hands in reaches the teacher, whose words come back", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const schoolClass = await signInTeacher({ baseURL, context, students: 1 });

  await page.goto(`/classes/${schoolClass.classId}/give`);
  await page.getByRole("link", { name: "Something to hand in" }).click();

  // Only what to do is asked, and its name comes from how that starts.
  await page
    .getByRole("textbox", { name: "What should they do?" })
    .fill("Put a plant in the dark. Write what happens to it.");

  await giveForAnyDay(page, { classId: schoolClass.classId, title: "Put a plant in the dark" });

  const { student, tablet } = await openTablet({ baseURL, browser, schoolClass });

  await startWork(student);
  await student.getByRole("button", { exact: true, name: "Write" }).click();
  await student.getByRole("textbox", { name: "Your answer" }).fill("It went pale and fell over.");

  const uploads: boolean[] = [];

  await student.route("**/api/work-files/new", async (route) => {
    uploads.push(route.request().postDataBuffer()?.includes('filename="apple-icon.') ?? false);
    await route.fulfill({ status: 500 });
  });

  const choosing = student.waitForEvent("filechooser");
  await student.getByRole("button", { exact: true, name: "Photo" }).click();
  const chooser = await choosing;
  await chooser.setFiles("src/app/apple-icon.png");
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
  await page.getByRole("link", { name: "Put a plant in the dark" }).click();
  await page.getByRole("link", { exact: true, name: "Check 1" }).click();

  await expect(page.getByText("It went pale and fell over.")).toBeVisible();

  await page.getByRole("textbox", { name: "Words for Student 1" }).fill("Why do you think so?");
  await page.getByRole("button", { name: "Another try" }).click();
  await page.getByRole("link", { name: "Done" }).click();

  await student.goto("/today");
  await student.getByRole("link", { name: "Start" }).click();

  await expect(student.getByText("Why do you think so?")).toBeVisible();

  // The words come first, and another go is a press of its own.
  await student.getByRole("button", { exact: true, name: "Try again" }).click();

  await expect(student.getByRole("textbox", { name: "Your answer" })).toHaveValue(
    "It went pale and fell over.",
  );

  await tablet.close();
});

test("a student who missed a question tries the exercise again, from the start", async ({
  baseURL,
  browser,
  context,
}) => {
  const schoolClass = await signInTeacher({ baseURL, context, students: 1 });
  const wheel = wheelQuestion({ skillId: null });

  const assignmentId = await giveWork(schoolClass, {
    content: toJson({
      questions: [wheel],
      versions: { [FIRST_VERSION]: [{ choices: [0, 1, 2], questionId: wheel.id }] },
    }),
    kind: "practice",
    title: "What rolls",
  });

  const { student, tablet } = await openTablet({ baseURL, browser, schoolClass });
  await student.goto(`/practice/${assignmentId}`);

  const say = async (answer: string) => {
    await student.getByRole("radio", { name: answer }).click();
    await student.getByRole("button", { exact: true, name: "Check" }).click();
    await student.getByRole("button", { exact: true, name: "Continue" }).click();
  };

  await say("a kite");

  await expect(student.getByText("1 to see again")).toBeVisible();

  await student.getByRole("button", { name: "Try again" }).click();
  await say("a cart");

  await expect(student.getByText("1 right answer")).toBeVisible();

  await tablet.close();
});

test("an essay goes on from one device to another, and neither loses a word", async ({
  baseURL,
  browser,
  context,
}) => {
  const schoolClass = await signInTeacher({ baseURL, context, students: 1 });

  const assignmentId = await giveWork(schoolClass, {
    content: { accepts: ["text"], prompt: "Where does the rain go?" },
    kind: "file",
    title: "Rain",
  });

  const { tablet: atSchool } = await openTablet({ baseURL, browser, schoolClass });
  const atHome = await browser.newContext({ baseURL });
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
  const schoolClass = await signInTeacher({ baseURL, context, students: 1 });
  const { student, tablet } = await openTablet({ baseURL, browser, schoolClass });
  await student.goto("/today");
  await student.getByRole("link", { name: "Ask an adult to come" }).click();

  // Whom they want is one press, and asking is another.
  await student.getByRole("button", { name: /Grace/u }).click();
  await student.getByRole("button", { name: "Ask Grace to come" }).click();

  await expect(student.getByText("Grace knows")).toBeVisible();

  await page.goto("/today");
  await page.getByRole("link", { name: "See who" }).click();
  await page.getByRole("button", { name: "I’m going" }).click();
  await student.reload();

  await expect(student.getByText("Grace is coming")).toBeVisible();

  await page.getByRole("button", { name: "We talked" }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await tablet.close();
});
