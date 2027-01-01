import { chromium } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { setSettings } from "../../../packages/core/src/schools/_test-utils/set-settings";
import { openTablet, startWork } from "./student";
import {
  checkHandedIn,
  giveForAnyDay,
  giveWork,
  openGive,
  signInMathTeacher,
  signInTeacher,
} from "./teacher";

const TEXT =
  "We put one plant in the light and one in a box. Both got the same water. The one in the light grew six leaves.";

const TO_READ =
  "The river was low that summer. Nina walked across on the stones and counted them as she went.";

test("a text is read point by point, and the student sees what their teacher sent", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const schoolClass = await openGive({ baseURL, context, make: "writing", page });
  await page.getByRole("textbox", { name: "What should they write?" }).fill("Two plants");
  await page.getByRole("button", { name: "Any kind" }).click();
  await page.getByRole("button", { exact: true, name: "Explanation" }).click();

  await expect(page.getByText("The why", { exact: true })).toBeVisible();

  // What the teacher wrote over ours outlives another press on the kind that's already picked.
  await page.getByRole("button", { name: "Change these" }).click();
  const point = page.getByRole("textbox", { exact: true, name: "Point 1" });
  await point.fill("Facts from our notebook");
  await page.getByRole("button", { exact: true, name: "Explanation" }).click();

  await expect(point).toHaveValue("Facts from our notebook");

  await page.getByRole("button", { exact: true, name: "Done" }).click();
  await giveForAnyDay(page, { classId: schoolClass.classId, title: "Two plants" });

  const { student, tablet } = await openTablet({ baseURL, browser, schoolClass });
  const answer = await startWork(student);
  await answer.fill(TEXT);
  await checkHandedIn(page, { student, title: "Two plants" });

  const next = page.getByRole("button", { exact: true, name: "Next" });

  // Nobody is graded by pressing past a point.
  await expect(next).toBeDisabled();

  await page.getByRole("button", { name: /exact facts or numbers for everything/u }).click();
  await next.click();

  // Another try can be asked for before the last point, and taken back.
  await page.getByRole("button", { name: "Screen options" }).click();
  await page.getByRole("menuitem", { name: "Ask Student 1 for another try" }).click();
  await page.getByRole("textbox", { name: "Words for Student 1" }).fill("Add the numbers");
  await page.getByRole("button", { name: "Ask Student 1 for another try" }).click();

  await expect(page.getByText("All checked")).toBeVisible();

  await page.getByRole("button", { name: "Undo the last one" }).click();
  await page.getByRole("button", { name: /doesn’t explain the facts yet/u }).click();
  await page.getByRole("textbox", { name: "Why" }).fill("Says what, not yet why");
  await next.click();
  await page.getByRole("button", { name: /but few words link them/u }).click();
  await next.click();
  await page.getByRole("button", { name: /help the reader follow/u }).click();
  await next.click();
  await page.getByRole("button", { name: "Send to Student 1" }).click();

  await expect(page.getByText("All checked")).toBeVisible();

  // "All checked" shows at the press, a moment before it's saved.
  await expect(async () => {
    await student.goto("/today");

    await expect(student.getByRole("link", { name: "Two plants" })).toBeVisible({ timeout: 3000 });
  }).toPass();

  await student.getByRole("link", { name: "Two plants" }).click();

  await expect(student.getByText("Says what, not yet why")).toBeVisible();
  await expect(student.getByText("The one in the light grew six leaves.")).toBeVisible();

  await tablet.close();
});

test("something to write goes from the library to a student, with what to read first", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const schoolClass = await signInMathTeacher({ baseURL, context, isWriting: true, students: 1 });

  await page.goto(`/library/${schoolClass.itemId}`);
  await page.getByRole("link", { name: /^Class activity/u }).click();
  await page.getByRole("link", { name: /^Give the writing to/u }).click();

  // All of it is filled in, and all of it is the teacher's to change.
  await page
    .getByRole("textbox", { name: "What should they write?" })
    .fill("Write to Ms. Adeyemi.");

  await expect(page.getByRole("button", { name: "Opinion" })).toBeVisible();

  await page.getByRole("button", { name: "Change it" }).click();

  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("One recess or two?");

  await page.getByRole("button", { exact: true, name: "Done" }).click();

  await giveForAnyDay(page, { classId: schoolClass.classId, title: "One recess or two?" });

  const { student, tablet } = await openTablet({ baseURL, browser, schoolClass });
  await startWork(student);

  await expect(student.getByText("Write to Ms. Adeyemi.")).toBeVisible();
  await expect(student.getByText("Two classes tried it for three weeks.")).toBeVisible();

  await tablet.close();
});

test("a child reads aloud, and hears nothing bad when the device can't hear them", async ({
  baseURL,
  context,
  page,
}) => {
  const schoolClass = await signInTeacher({ baseURL, context, students: 1 });

  const assignmentId = await giveWork(schoolClass, {
    content: { author: null, language: "en", text: TO_READ, title: "Stones" },
    kind: "readAloud",
    title: "Stones",
  });

  // A browser of its own, whose microphone is a tone and whose permission is already given.
  const listening = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });

  const { student, tablet } = await openTablet({ baseURL, browser: listening, schoolClass });
  await setSettings(schoolClass.schoolId, { ai: { "6": "on" }, aiTools: { readAloud: true } });
  await student.goto(`/read/${assignmentId}`);

  const heard = student.waitForResponse((response) =>
    response.url().endsWith("/api/student-voice"),
  );

  await student.getByRole("button", { name: "Read aloud" }).click();
  const answer = await heard;

  await expect(answer.json()).resolves.toMatchObject({ status: "heard" });

  await student.getByRole("button", { name: "I’m done" }).click();

  // No model is reached from a test, so nobody could listen, and the child hears nothing bad about it.
  await expect(
    student.getByText("Your teacher can listen instead", { exact: false }),
  ).toBeVisible();

  await page.goto(`/given/${assignmentId}`);

  await expect(page.getByText("No number")).toBeVisible();

  await tablet.close();
  await listening.close();
});
