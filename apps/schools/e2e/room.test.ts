import { db, eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { courseFixture } from "../../../packages/testing/src/fixtures/courses";
import { libraryChapterFixture } from "../../../packages/testing/src/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
} from "../../../packages/testing/src/fixtures/library-lessons";
import { playableLessonFixture } from "../../../packages/testing/src/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "../../../packages/testing/src/fixtures/skills";
import { holdUpCards } from "./hold-up-cards";
import { signInTeacher } from "./teacher";

const QUESTION = "Which one rolls?";

/** A class outside the places without cards, at a course with one question a card can answer. */
async function signInWithQuestions(input: Parameters<typeof signInTeacher>[0]) {
  const [schoolClass, course, chapter, { lesson }, skill] = await Promise.all([
    signInTeacher(input),
    courseFixture({ stage: "youngTeens" }),
    libraryChapterFixture(),
    playableLessonFixture({ lesson: { stage: "youngTeens" }, steps: ["explanation"] }),
    skillFixture(),
  ]);

  await db
    .insert(tables.courseChapters)
    .values({ chapterId: chapter.id, courseId: course.id, level: "beginner", position: 0 });

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });
  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

  const { classSubjectId, schoolId } = schoolClass;

  await itemFixture({
    content: {
      context: null,
      fixedOrder: true,
      image: null,
      options: ["a kite", "a cart", "a drum"].map((text) => ({
        isCorrect: text === "a cart",
        misconception: null,
        reason: "It has wheels.",
        text,
      })),
      question: QUESTION,
      select: 1,
      visual: null,
    },
    skillId: skill.id,
    stage: "youngTeens",
  });

  await db.update(tables.schools).set({ place: "GB" }).where(eq(tables.schools.id, schoolId));

  await asSchool(schoolId, (client) =>
    client
      .update(tables.classSubjects)
      .set({ grades: [{ course: course.id, grade: "6" }] })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  return schoolClass;
}

test("cards read with no signal reach each student's own record by themselves", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInWithQuestions({ baseURL, context });

  const listAnswers = () =>
    asSchool(schoolId, (client) =>
      client.query.workAnswers.findMany({ columns: { personId: true, verdict: true, via: true } }),
    );

  await holdUpCards(page, ["B", "A"]);
  await page.goto("/today");

  // The phone keeps the class's questions once the page is idle, after the app's own files.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const opening = indexedDB.open("zoonk-schools", 1);

            opening.addEventListener("success", () => {
              const keys = opening.result.transaction("kept").objectStore("kept").getAllKeys();

              keys.addEventListener("success", () => {
                opening.result.close();

                resolve(
                  keys.result.some(
                    (key) => typeof key === "string" && key.startsWith("ready-room:"),
                  ),
                );
              });
            });
          }),
      ),
    )
    .toBe(true);

  await context.setOffline(true);
  await page.goto(`/classes/${classId}/ask`);
  await page.getByRole("button", { name: "Start" }).click();

  await expect(page.getByText(QUESTION)).toBeVisible();

  await page.getByRole("button", { name: "Read the cards" }).click();

  await expect(page.getByText("2 of 3")).toBeVisible();

  await page.getByRole("button", { name: "Student 3" }).click();
  await page.getByRole("button", { name: "B, a cart" }).click();
  await page.getByRole("button", { name: "Show the answer" }).click();
  await page.getByRole("button", { name: "Finish" }).click();

  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect(listAnswers()).resolves.toStrictEqual([]);

  await context.setOffline(false);

  const [first, second, third] = enrollments;

  await expect.poll(listAnswers).toHaveLength(3);

  const answers = await listAnswers();

  expect(answers).toStrictEqual(
    expect.arrayContaining([
      { personId: first?.personId, verdict: "right", via: "card" },
      { personId: second?.personId, verdict: "wrong", via: "card" },
      { personId: third?.personId, verdict: "right", via: "tap" },
    ]),
  );
});

test("a big screen nobody signed in on follows the teacher, and waits for the answer", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId } = await signInWithQuestions({ baseURL, context });

  await page.goto(`/classes/${classId}/ask`);
  await page.getByRole("radio", { name: "Hands" }).click();
  await page.getByRole("button", { name: "Show on a big screen" }).click();

  const code = page.getByText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/u);

  await expect(code).toBeVisible();

  const typed = await code.innerText();
  await page.getByRole("button", { name: "Close" }).click();

  const projector = await browser.newContext({ baseURL });
  const wall = await projector.newPage();
  await wall.goto("/board");

  await wall
    .getByRole("textbox", { name: "Type the code on your phone" })
    .pressSequentially(typed.replace("-", ""));

  await expect(wall.getByRole("heading", { name: "6A" })).toBeVisible();

  await page.getByRole("button", { name: "Start" }).click();

  await expect(wall.getByRole("heading", { name: QUESTION })).toBeVisible();

  await page.getByRole("button", { name: "How many hands for B?" }).click();
  await page.getByRole("button", { exact: true, name: "2" }).click();

  await expect(wall.getByRole("img", { name: "Right" })).toBeHidden();

  await page.getByRole("button", { name: "Show the answer" }).click();

  await expect(wall.getByRole("img", { name: "Right" })).toBeVisible();

  await projector.close();
});
