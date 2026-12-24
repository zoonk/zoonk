import { countRows, found, prisma } from "@zoonk/db";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { searchCourses } from "../courses/search-courses";
import {
  publishInstrumentCourse,
  updateInstrumentCourses,
} from "../library/instruments/publish-instrument-course";
import { setUpPlanInSteps } from "../plans/_test-utils/set-up-plan";
import { PlanConflictError } from "../plans/plan-conflict";
import * as refresh from "../plans/refresh-goal-path";
import { answerPathOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { getUnfinishedOnboardingDraft } from "../view-models/onboarding/get-unfinished-onboarding-draft";
import {
  instrumentDraft,
  listPathLessons,
  startInstrumentGoal,
} from "./_test-utils/instrument-goal";
import { createPathGoals } from "./create-goals";
import { prepareCourseGoalPlan } from "./prepare-course-goal-plan";
import { startCoursePath } from "./start-course-goal";

async function countKnown(goalId: string) {
  const items = await listPathLessons(goalId);
  const lessons = items.filter((item) => item.kind === "lesson");
  const first = lessons.findIndex((item) => item.status === "todo");

  return {
    first: lessons[first]?.lessonId,
    known: lessons.filter((item) => item.status === "testedOut").length,
    leading: first,
  };
}

function answerLevel(goalId: string, level: "basic" | "intermediate" | "none") {
  return answerPathOnboardingQuestion({ goalId, input: { level, question: "level" } });
}

async function versionsOf(lessonId: string | undefined) {
  const steps = await prisma.orm.public.Step.where({ lessonId: lessonId!, retiredAt: null }).all();
  return [...new Set(steps.map((step) => step.version))];
}

describe("a goal to play an instrument", () => {
  it("opens lesson 1 at once, in the learner's language, with no question but how much they play", async () => {
    const { firstLesson, goal } = await startInstrumentGoal({ language: "pt" });

    const lesson = await prisma.orm.public.Lesson.where({ id: firstLesson!.id })
      .include("steps", (rows) => rows.orderBy((row) => row.position.asc()).include("mediaAsset"))
      .firstOrThrow();

    expect(firstLesson?.status).toBe("ready");
    expect(lesson.steps[0]?.mediaAsset?.url).toBe("/instruments/guitar.webp");
    expect(lesson.language).toBe("pt");
    expect(lesson.steps.at(-1)?.content).toMatchObject({ template: "play" });

    const setup = await getPathOnboarding({ goalId: goal.id });

    expect(setup).toMatchObject({
      onboarding: {
        instrument: { family: "frets", id: "guitar" },
        planReadiness: { readingNotice: false },
        steps: ["buddy", "level", "plan"],
      },
    });
  });

  it("closes its stages with a piece to play, never a fight", async () => {
    const { goal } = await startInstrumentGoal();
    const items = await listPathLessons(goal.id);
    const closers = items.filter((item) => item.kind !== "lesson");

    expect(closers.length).toBeGreaterThan(0);
    expect(new Set(closers.map((item) => item.kind))).toStrictEqual(new Set(["practice"]));
  });

  it("starts later for a learner who plays already, and further back again when they correct it", async () => {
    const { firstLesson, goal } = await startInstrumentGoal();

    await answerLevel(goal.id, "intermediate");
    const songs = await countKnown(goal.id);

    expect(songs.known).toBe(songs.leading);
    expect(songs.known).toBeGreaterThan(0);

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ openingLessonId: songs.first });

    await answerLevel(goal.id, "basic");

    const little = await countKnown(goal.id);

    expect(little.known).toBeLessThan(songs.known);

    await answerLevel(goal.id, "none");

    await expect(countKnown(goal.id)).resolves.toStrictEqual({
      first: firstLesson?.id,
      known: 0,
      leading: 0,
    });

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ openingLessonId: firstLesson?.id });
  });

  it("still starts later for a learner who plays already when other writes keep beating the new plan's placement", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await createPathGoals({ goals: [instrumentDraft("guitar")], timeZone: "UTC" });
    const { id: goalId } = await prisma.orm.public.Goal.where({ userId: user.id }).firstOrThrow();
    await answerLevel(goalId, "intermediate");

    const busy = vi
      .spyOn(refresh, "refreshGoalPath")
      .mockRejectedValueOnce(new PlanConflictError());

    await expect(prepareCourseGoalPlan({ goalId })).rejects.toThrow(PlanConflictError);

    busy.mockRestore();

    await prepareCourseGoalPlan({ goalId });
    await setUpPlanInSteps(goalId);

    const songs = await countKnown(goalId);

    expect(songs.known).toBeGreaterThan(0);
    expect(songs.known).toBe(songs.leading);
  });

  it("opens the goal a learner already has when they type the instrument again", async () => {
    const { goal, user } = await startInstrumentGoal();
    const card = await onboardingDraftFixture({ prompt: "play guitar", userId: user.id });

    const again = await createPathGoals({
      goals: [{ ...instrumentDraft("guitar"), details: { onboardingId: card.id } }],
      timeZone: "UTC",
    });

    expect(again).toMatchObject({ goals: [{ id: goal.id }], status: "created" });
    await expect(countRows(prisma.orm.public.Goal.where({ userId: user.id }))).resolves.toBe(1);
    await expect(getUnfinishedOnboardingDraft()).resolves.toBeNull();
  });

  it("starts the instrument's course from a card whose app sends back only the details", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { instrument, ...known } = instrumentDraft("guitar");

    const created = await createPathGoals({
      goals: [{ ...known, details: { playsInstrument: instrument } }],
      timeZone: "UTC",
    });

    const saved = await prisma.orm.public.Goal.where({ userId: user.id })
      .include("primaryCourse")
      .firstOrThrow();

    expect(created).toMatchObject({ firstLesson: { status: "ready" }, status: "created" });
    expect(saved.primaryCourse?.instrument).toBe("guitar");
  });

  it("publishes one course when two learners are the first at once, and one per language", async () => {
    const input = { instrument: "trumpet", language: "tr" } as const;

    const both = await Promise.all([
      publishInstrumentCourse(input),
      publishInstrumentCourse(input),
    ]);

    const other = await publishInstrumentCourse({ ...input, language: "pl" });

    expect(both[0]).not.toBeNull();
    expect(both[1]).toStrictEqual(both[0]);
    expect(other?.courseId).not.toBe(both[0]?.courseId);

    const courses = await prisma.orm.public.Course.where((row) =>
      row.id.in([both[0]?.courseId ?? "", other?.courseId ?? ""]),
    ).all();

    expect(new Set(courses.map((course) => course.familyId)).size).toBe(1);
  });

  it("lists a course it publishes where people look for one", async () => {
    await publishInstrumentCourse({ instrument: "oboe", language: "fr" });

    await expect(
      searchCourses({ filterByLanguage: true, language: "fr", query: "hautbois" }),
    ).resolves.toMatchObject([{ instrument: "oboe" }]);
  });

  it("brings a corrected lesson to a course as a new version, and leaves the rest alone", async () => {
    const course = await publishInstrumentCourse({ instrument: "tuba", language: "de" });

    const [outdated, kept] = await prisma.orm.public.Lesson.where((row) =>
      row.homeChapter.some((entry) => entry.homeCourseId.eq(course!.courseId)),
    )
      .orderBy((row) => row.id.asc())
      .limit(2)
      .all();

    await found(
      prisma.orm.public.Course.where({ id: course!.courseId }).updateAll({
        promptVersion: "method:earlier",
      }),
    );

    await found(
      prisma.orm.public.Lesson.where({ id: outdated!.id }).updateAll({
        promptVersion: "method:earlier",
        title: "Earlier title",
      }),
    );

    await updateInstrumentCourses();

    await expect(versionsOf(outdated?.id)).resolves.toStrictEqual([2]);
    await expect(versionsOf(kept?.id)).resolves.toStrictEqual([1]);

    await expect(
      prisma.orm.public.Lesson.where({ id: outdated!.id }).firstOrThrow(),
    ).resolves.toMatchObject({ slug: outdated?.slug, title: outdated?.title });
  });

  it("starts another language's course in the learner's own, written there and then", async () => {
    const english = await publishInstrumentCourse({ instrument: "flute", language: "en" });
    const user = await userFixture();
    mockSession(user.id);

    const started = await startCoursePath({
      courseId: english?.courseId ?? "",
      input: { language: "it", timeZone: "UTC" },
    });

    const goal = started.status === "created" ? started.goal : null;

    const course = await prisma.orm.public.Course.where({
      id: goal?.primaryCourseId ?? "",
    }).firstOrThrow();

    expect(course).toMatchObject({ instrument: "flute", language: "it" });
  });
});
