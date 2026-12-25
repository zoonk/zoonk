import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { type Page, expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { ANSWERED } from "./onboarding-fixtures";
import { openAs, pressThrough, storyOnward } from "./study-flow";

const COURSE_TITLE = "Atoms up close";

/**
 * A plan of a Library course's whole Beginner level, its challenge won and one lesson left:
 * finishing that lesson finishes the level.
 */
async function createLastLessonGoal(userId: string, kind: "exam" | "learn" = "learn") {
  const [course, chapter, skill, { lesson }] = await Promise.all([
    courseFixture({ isPublished: true, title: COURSE_TITLE }),
    libraryChapterFixture({ title: "Inside the atom" }),
    skillFixture({ name: "Atoms" }),
    playableLessonFixture({ lesson: { title: "An almost empty atom" }, steps: ["explanation"] }),
  ]);

  // The level counts the chapters it had when the plan began, so the chapter joins it first.
  const [goal] = await Promise.all([
    goalFixture({ kind, primaryCourseId: course.id, timezone: "UTC", userId }),
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "beginner" }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
  ]);

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      items: [{ chapterId: chapter.id, lessonId: lesson.id, skillId: skill.id }],
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId }),
  ]);

  await db
    .update(tables.planItems)
    .set({ status: "done" })
    .where(matching.planItems({ kind: "boss", planId: plan.id }));

  return { course, goal, lesson, plan };
}

/** An exam's Beginner level finished and its certificate unclaimed. */
async function createFinishedLevelExamGoal(userId: string) {
  const { goal, plan } = await createLastLessonGoal(userId, "exam");

  await db
    .update(tables.planItems)
    .set({ status: "done" })
    .where(matching.planItems({ kind: { in: ["chapter", "lesson"] }, planId: plan.id }));

  return goal;
}

/** The lesson's story reaches the certificate after what else the lesson earned. */
async function finishLastLesson(page: Page, lessonId: string) {
  await page.goto(`/learn/${lessonId}`);

  await expect(page.getByText("A cloud, not a little ball")).toBeVisible();

  await page.getByRole("button", { name: /^Continue/u }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Lesson complete" })).toBeVisible();

  await pressThrough(
    page,
    () => storyOnward(page).click({ timeout: 1000 }),
    page.getByRole("heading", { level: 1, name: "Beginner complete!" }),
  );
}

function readCertificate(goalId: string) {
  return db.query.certificates
    .findFirst({
      columns: { code: true, shownAt: true },
      where: { courseLevel: "beginner", goalId, kind: "course" },
    })
    .then(foundRow);
}

test.describe("Course certificates", () => {
  test("a Plus learner's finished level shows its certificate, whose link opens for anyone", async ({
    browser,
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const [{ course, goal, lesson }, name] = await Promise.all([
      createLastLessonGoal(noProgressUser.id),
      db.query.users
        .findFirst({ columns: { name: true }, where: { id: noProgressUser.id } })
        .then(foundRow),
      db
        .insert(tables.subscriptions)
        .values({
          plan: "plus",
          provider: "zoonk",
          referenceId: noProgressUser.id,
          status: "active",
        })
        .returning()
        .then(foundRow),
    ]);

    await finishLastLesson(page, lesson.id);

    await expect(
      page.getByRole("img", { name: `${name.name} completed ${COURSE_TITLE} · Beginner` }),
    ).toBeVisible();

    const certificate = await readCertificate(goal.id);

    await expect
      .poll(async () => {
        const row = await readCertificate(goal.id);
        return row.shownAt;
      })
      .not.toBeNull();

    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();

    try {
      await visitorPage.goto(`/c/${certificate.code}`);

      await expect(
        visitorPage.getByRole("heading", {
          level: 1,
          name: `${name.name} completed ${COURSE_TITLE} · Beginner`,
        }),
      ).toBeVisible();

      await expect(visitorPage.getByRole("button", { name: "Share" })).toBeHidden();

      await expect(
        visitorPage
          .getByRole("region", { name: "Start at your level." })
          .getByRole("link", { exact: true, name: "Start course" }),
      ).toHaveAttribute("href", new RegExp(`/start/course/${course.id}`, "u"));
    } finally {
      await visitor.close();
    }
  });

  test("a free learner's certificate waits behind the gate and stays theirs", async ({
    browser,
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const { goal, lesson } = await createLastLessonGoal(noProgressUser.id);
    await finishLastLesson(page, lesson.id);

    await expect
      .poll(async () => {
        const row = await readCertificate(goal.id);
        return row.shownAt;
      })
      .not.toBeNull();

    await page.getByRole("link", { name: "View" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Certificates need a subscription" }),
    ).toBeVisible();

    await expect(page.getByRole("button", { name: "Share" })).toBeHidden();

    const certificate = await readCertificate(goal.id);

    await page.getByRole("link", { name: "Subscribe" }).click();

    await expect(page).toHaveURL(/\/subscription$/u);

    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();

    try {
      await visitorPage.goto(`/c/${certificate.code}`);

      await expect(
        visitorPage.getByRole("heading", { level: 1, name: "We couldn’t find this certificate" }),
      ).toBeVisible();
    } finally {
      await visitor.close();
    }
  });

  test("leaving Plan during a claim keeps Today open and the certificate unshown", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createFinishedLevelExamGoal(noProgressUser.id);
    await page.setViewportSize({ height: 844, width: 390 });
    await page.goto("/plan");

    const today = page
      .getByRole("navigation", { name: "Learning tabs" })
      .getByRole("link", { name: /^Today\b/u });

    await expectHydrated(today);

    const followed = await holdActionAnswer(page, "/plan", {
      away: /\/(?:c\/[^/?]+|certificates)(?:\?|$)/u,
      start: () => page.getByRole("button", { name: "Get your certificate" }).click(),
      whileHeld: async () => {
        await expect(readCertificate(goal.id)).resolves.toMatchObject({ shownAt: null });

        await today.click();

        await expect(page).toHaveURL(/\/today$/u);
      },
    });

    expect(followed).toBe(false);
    await expect(readCertificate(goal.id)).resolves.toMatchObject({ shownAt: null });
    await expect(page).toHaveURL(/\/today$/u);
  });
});

test("a finished goal offers its next level from Today and the Plan", async ({
  browser,
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const { course, goal, plan } = await createLastLessonGoal(noProgressUser.id);
  const chapter = await libraryChapterFixture({ level: "intermediate", title: "Electron shells" });

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "intermediate" }),
    db
      .update(tables.goals)
      .set({
        audience: "practitioner",
        details: { answered: [...ANSWERED, "placement"], courseLevel: "beginner", purpose: "deep" },
        subjectIsDiscipline: true,
      })
      .where(eq(tables.goals.id, goal.id)),
    db.update(tables.planItems).set({ status: "done" }).where(eq(tables.planItems.planId, plan.id)),
  ]);

  const other = await openAs(browser, noProgressUser);
  await Promise.all([page.goto("/plan"), other.goto("/today")]);

  await expect(
    page.getByText("Next level", { exact: true }).filter({ visible: true }),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeHidden();
  await expect(page.getByText("For professionals", { exact: true })).toBeHidden();
  await expect(other.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  const keepGoing = other.getByRole("button", { exact: true, name: "Keep going" });

  await expect(keepGoing).toBeVisible();

  await keepGoing.click();
  const readNext = () => db.query.goals.findFirst({ where: { replacesGoalId: goal.id } });

  await expect
    .poll(readNext)
    .toMatchObject({ details: { courseLevel: "intermediate" }, status: "active" });

  const next = await readNext();

  await expect(other).toHaveURL(/\/today$/u);
  await expect(other.getByRole("button", { name: /^Atoms up close\b/u })).toBeVisible();

  await expect(
    db.query.userLearningProfiles.findFirst({ where: { userId: noProgressUser.id } }),
  ).resolves.toMatchObject({ activeGoalId: next?.id });

  const planOffer = page
    .getByRole("button", { exact: true, name: "Keep going" })
    .filter({ visible: true });

  await planOffer.click();

  await expect
    .poll(() => db.$count(tables.goals, eq(tables.goals.userId, noProgressUser.id)))
    .toBe(2);
});
