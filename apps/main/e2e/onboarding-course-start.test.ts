import { PROFILE_QUESTIONS } from "@zoonk/core/profile/questions/profile-question-rules";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getAiOrganization } from "@zoonk/e2e/fixtures/orgs";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  courseBandsFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { isJsonObject } from "@zoonk/utils/json";
import { startCourseWithLevel } from "./course-start";
import { type Page, expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { reachProfileQuestion, testLeave } from "./onboarding-fixtures";

const GOAL_URL = /\/start\/(?<goalId>[0-9a-f-]{36})$/u;

/** A server that hasn't started a course yet loads that route's code first, as the first test in a shard. */
const FIRST_START_TIMEOUT_MS = 10_000;

async function createOutlinedCourse() {
  const id = uniqueTag();
  const org = await getAiOrganization();

  const course = await courseFixture({
    isPublished: true,
    language: "en",
    organizationId: org.id,
    slug: `e2e-robotics-${id}`,
    title: `E2E Robotics ${id}`,
  });

  await Promise.all(
    ["What robots are made of", "How robots decide"].map(async (title, position) => {
      const chapter = await libraryChapterFixture({
        homeCourseId: course.id,
        level: "overview",
        slug: `chapter-${position}-${id}`,
        title: `${title} ${id}`,
      });

      await courseChapterFixture({
        chapterId: chapter.id,
        courseId: course.id,
        level: "overview",
        position,
      });

      await Promise.all(
        [0, 1].map(async (lessonPosition) => {
          const name = `Lesson ${position + 1}.${lessonPosition + 1} ${id}`;

          const [lesson, skill] = await Promise.all([
            libraryLessonFixture({
              estimatedMinutes: 3,
              homeChapterId: chapter.id,
              level: "overview",
              slug: `lesson-${position}-${lessonPosition}-${id}`,
              title: name,
            }),
            skillFixture({ name: `Skill of ${name}` }),
          ]);

          await Promise.all([
            chapterLessonFixture({
              chapterId: chapter.id,
              lessonId: lesson.id,
              position: lessonPosition,
            }),
            lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
          ]);
        }),
      );
    }),
  );

  await courseBandsFixture({
    courseId: course.id,
    levels: ["beginner", "intermediate", "advanced"],
  });

  const coursePath = `/b/${org.slug}/c/${course.slug}`;

  return { chapterPath: `${coursePath}/ch/chapter-1-${id}`, course, coursePath };
}

async function startFromHero(
  page: Page,
  { link = "Start course", name }: { link?: string; name: string },
) {
  await page.getByRole("region", { name }).getByRole("link", { name: link }).click();
}

async function readGoalId(page: Page): Promise<string> {
  await expect(page).toHaveURL(GOAL_URL);

  return GOAL_URL.exec(new URL(page.url()).pathname)?.groups?.goalId ?? "";
}

test.describe("Starting a course from its page", () => {
  test("asks the level before anything exists, then creates the goal on Start and asks only what's left", async ({
    page,
  }) => {
    const { course, coursePath } = await createOutlinedCourse();

    await page.goto(coursePath);
    await startFromHero(page, { name: course.title });

    await expect(page).toHaveURL(new RegExp(`/start/course/${course.id}$`, "u"));

    const level = "How much do you already know?";

    await expect(page.getByRole("heading", { level: 1, name: level })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "I want to" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Here’s what we understood" })).toBeHidden();

    await expect(
      db.$count(tables.goals, eq(tables.goals.primaryCourseId, course.id)),
    ).resolves.toBe(0);

    const session = await page.request.get("/api/auth/get-session");

    await expect(session.json()).resolves.toBeNull();

    const sidebar = page.getByRole("complementary", { name: "Sidebar" });
    const guest = page.waitForResponse("**/api/learner/summary");

    await holdActionAnswer(page, `/start/course/${course.id}*`, {
      start: () => startCourseWithLevel(page),
      whileHeld: async () => {
        const response = await guest;
        await response.json();

        await expect(sidebar.getByRole("link", { name: "Log in" })).toBeVisible();
      },
    });

    const goalId = await readGoalId(page);

    await expect(sidebar.getByRole("button", { name: /Switch goal$/u })).toContainText(
      course.title,
    );

    await reachProfileQuestion(page, "Do you work or study?");

    // The buddy picked on the way is saved before the goal is read as it was left.
    await expect
      .poll(async () => {
        const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
        return isJsonObject(saved.details) ? saved.details.answered : null;
      })
      .toContain("buddy");

    const beforeLeaving = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
    await page.goto("/");

    await expect(page).toHaveURL(/\/learn$/u);

    await expect(page.getByRole("heading", { level: 1, name: "Your plan is ready" })).toBeVisible();

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goalId)),
    ).resolves.toBe(0);

    await page.getByRole("button", { name: "Tailor my plan" }).click();

    await expect(page).toHaveURL(
      (url) => url.pathname === `/start/${goalId}` && url.searchParams.get("tailor") === "true",
    );

    await reachProfileQuestion(page, "Do you work or study?");

    await expect(page.getByRole("heading", { name: level })).toBeHidden();

    await expect(
      db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    ).resolves.toMatchObject({
      details: beforeLeaving.details,
      targetDate: beforeLeaving.targetDate,
    });

    await page.getByRole("button", { exact: true, name: "More" }).click();
    await page.getByRole("menuitem", { name: "Skip all" }).click();

    await expect(page.getByRole("heading", { name: level })).toBeHidden();

    await expect
      .poll(async () => {
        const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
        return isJsonObject(goal.details) ? goal.details.answered : null;
      })
      .toStrictEqual(["level", "buddy", ...PROFILE_QUESTIONS]);

    await expect(
      db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    ).resolves.toMatchObject({
      details: {
        answered: ["level", "buddy", ...PROFILE_QUESTIONS],
        courseStart: { chapterId: null },
        level: "basic",
      },
      kind: "learn",
      primaryCourseId: course.id,
      targetDate: null,
      title: course.title,
    });

    await page.goto(coursePath);
    await startFromHero(page, { link: "Continue your plan", name: course.title });

    await expect(page).toHaveURL(new RegExp(`/start/${goalId}$`, "u"));
  });

  test("leaving the start goes back to the page it opened from, or to the course", async ({
    page,
  }) => {
    const { chapterPath, course, coursePath } = await createOutlinedCourse();

    for (const from of [coursePath, chapterPath]) {
      // oxlint-disable-next-line no-await-in-loop -- One tab, whose history each way in adds to.
      await test.step(from, async () => {
        await page.goto(from);
        await page.getByRole("link", { name: "Start course" }).first().click();

        await expect(page).toHaveURL((url) => url.pathname === `/start/course/${course.id}`);

        await testLeave(page).click();

        await expect(page).toHaveURL((url) => url.pathname === from);
      });
    }

    const shared = await page.context().newPage();
    await shared.goto(`/start/course/${course.id}`);

    await expect(shared.getByRole("radio")).toHaveCount(5);

    await testLeave(shared).click();

    await expect(shared).toHaveURL((url) => url.pathname === coursePath);
  });

  test("adding a course keeps the previous plan reachable from Learn", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const userId = noProgressUser.id;
    const { course, coursePath } = await createOutlinedCourse();
    const goal = await goalFixture({ title: "ENEM 2027", userId });
    const plan = await planFixture({ goalId: goal.id });
    await learningProfileFixture({ activeGoalId: goal.id, userId });

    await page.goto(coursePath);

    const hero = page.getByRole("region", { name: course.title });

    await expect(hero.getByRole("heading", { name: course.title })).toBeVisible();
    await expect(hero.getByText("Start free, no account needed.")).toBeHidden();
    await expect(hero.getByText(goal.title)).toHaveCount(0);

    await startFromHero(page, { name: course.title });

    await expect(page.getByRole("radio")).toHaveCount(5);

    const profile = () =>
      db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow);

    await expect(profile()).resolves.toMatchObject({ activeGoalId: goal.id });

    await startCourseWithLevel(page);
    const added = await readGoalId(page);

    await expect(profile()).resolves.toMatchObject({ activeGoalId: added });

    await page.goto("/learn");
    await page.getByRole("button", { name: /^E2E Robotics .*Switch goal$/u }).click();
    await page.getByRole("menuitemradio", { name: goal.title }).click();

    await expect.poll(profile).toMatchObject({ activeGoalId: goal.id });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ goalId: goal.id });
  });

  test("a learner at the goal limit sees how to make room before choosing a level", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const userId = noProgressUser.id;
    const { course, coursePath } = await createOutlinedCourse();

    const [first] = await Promise.all([
      goalFixture({ title: "Biology", userId }),
      goalFixture({ title: "Chemistry", userId }),
      goalFixture({ title: "Physics", userId }),
    ]);

    await learningProfileFixture({ activeGoalId: first.id, userId });
    await page.goto(coursePath);

    await startFromHero(page, { name: course.title });

    await expect(page).toHaveURL(new RegExp(`/start/course/${course.id}$`, "u"));

    await expect(
      page.getByRole("status").getByText(/Pause a goal in its full plan/u),
    ).toBeVisible();

    await expect(page.getByRole("radio")).toHaveCount(0);
  });

  test("a visitor who goes back while the course starts stays there, and the start still stands", async ({
    page,
  }) => {
    const { course, coursePath } = await createOutlinedCourse();

    await page.goto(coursePath);
    await startFromHero(page, { name: course.title });

    await expect(page).toHaveURL(new RegExp(`/start/course/${course.id}$`, "u"));

    const followed = await holdActionAnswer(page, `/start/course/${course.id}*`, {
      away: GOAL_URL,
      start: () => startCourseWithLevel(page),
      whileHeld: async () => {
        await page.goBack();

        await expect(page).toHaveURL((url) => url.pathname === coursePath);
      },
    });

    expect(followed).toBe(false);
    await expect(page).toHaveURL((url) => url.pathname === coursePath);

    await expect(
      db.$count(tables.goals, eq(tables.goals.primaryCourseId, course.id)),
    ).resolves.toBe(1);
  });
});

test.describe("Starting a course in another language", () => {
  test("says the lessons will be in the app's language, and opens that goal again", async ({
    page,
  }) => {
    const { course, coursePath } = await createOutlinedCourse();

    const chapter = foundRow(
      await db.query.courseChapters.findFirst({ where: { courseId: course.id } }),
    );

    await page.goto(`/pt/start/course/${course.id}?chapter=${chapter.chapterId}`);

    await expect(
      page.getByRole("heading", { level: 1, name: "Quanto você já sabe?" }),
    ).toBeVisible();

    await expect(page.getByText(/inglês.*português/u)).toBeVisible();
    await expect(page.getByRole("list").getByText(/What robots are made of/u)).toBeHidden();

    await startCourseWithLevel(page, { button: "Continuar", level: /^O básico/u });

    await expect(page).toHaveURL(/\/pt\/start\/[0-9a-f-]{36}$/u, {
      timeout: FIRST_START_TIMEOUT_MS,
    });

    const goalId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

    await expect(
      db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    ).resolves.toMatchObject({ language: "pt", primaryCourseId: null, sourceCourseId: course.id });

    await page.goto(coursePath);
    const resume = page.getByRole("link", { name: "Continue your plan" }).first();

    await expect(resume).toHaveAttribute("href", `/start/${goalId}`);

    await page.goto(`/pt/start/course/${course.id}`);

    await expect(page).toHaveURL((url) => url.pathname === `/pt/start/${goalId}`);
  });
});
