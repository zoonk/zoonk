import { db, eq, foundRow, tables } from "@zoonk/db";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  mistakeFixture,
  playableMistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { mistakeListInputSchema } from "./contract";
import { countGoalMistakes } from "./count-goal-mistakes";
import { listCurrentUserMistakes } from "./list-current-user-mistakes";

const query = (input: object = {}) => mistakeListInputSchema.parse(input);

describe(listCurrentUserMistakes, () => {
  it("offers one round of ten when more mistakes wait", async () => {
    const user = await signInLearner();

    await Promise.all(
      Array.from({ length: 11 }, () => playableMistakeFixture({ userId: user.id })),
    );

    await expect(listCurrentUserMistakes(query())).resolves.toMatchObject({
      availability: { ready: 10 },
      counts: { open: 11 },
    });
  });

  it("requires a signed-in learner", async () => {
    mockSession(null);

    await expect(listCurrentUserMistakes(query())).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("lists only the learner's own mistakes, newest first, with their snapshots", async () => {
    const [user, other, skill] = await Promise.all([
      userFixture(),
      userFixture(),
      skillFixture({ name: "Percentages" }),
    ]);

    mockSession(user.id);

    const [older, newer] = await Promise.all([
      mistakeFixture({
        cause: "trap",
        createdAt: new Date("2026-09-01"),
        skillId: skill.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: new Date("2026-09-05"),
        snapshot: { answer: "20", question: "Half of 10?" },
        userId: user.id,
      }),
      mistakeFixture({ userId: other.id }),
    ]);

    const result = await listCurrentUserMistakes(query());

    expect(result.status === "ready" && result.mistakes.map((mistake) => mistake.id)).toStrictEqual(
      [newer.id, older.id],
    );

    expect(result.status === "ready" && result.mistakes[0]?.snapshot).toStrictEqual({
      answer: "20",
      question: "Half of 10?",
    });

    expect(result.status === "ready" && result.mistakes[1]?.skill).toStrictEqual({
      id: skill.id,
      name: "Percentages",
    });
  });

  it("publishes mistakes from mock grading after the sitting finishes", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

    const [sitting, item] = await Promise.all([
      db
        .insert(tables.mockExams)
        .values({ conditions: {}, sectionStartedAt: new Date(), userId: user.id })
        .returning()
        .then(foundRow),
      itemFixture({ heldFor: "mock", skillId: skill.id }),
    ]);

    const attempt = await attemptFixture({
      itemId: item.id,
      mockExamId: sitting.id,
      userId: user.id,
    });

    const mistake = await mistakeFixture({
      attemptId: attempt.id,
      itemId: item.id,
      userId: user.id,
    });

    mockSession(user.id);

    await expect(listCurrentUserMistakes(query())).resolves.toMatchObject({
      counts: { open: 0 },
      mistakes: [],
    });

    await db
      .update(tables.mockExams)
      .set({ finishedAt: new Date(), status: "finished" })
      .where(eq(tables.mockExams.id, sitting.id));

    await expect(listCurrentUserMistakes(query())).resolves.toMatchObject({
      counts: { open: 1 },
      mistakes: [{ id: mistake.id }],
    });
  });

  it("filters by cause and status and counts every chip", async () => {
    const user = await signInLearner();

    await Promise.all([
      playableMistakeFixture({ cause: "trap", userId: user.id }),
      mistakeFixture({ cause: "trap", status: "fixed", userId: user.id }),
      playableMistakeFixture({ cause: "gap", userId: user.id }),
      playableMistakeFixture({ userId: user.id }),
    ]);

    const result = await listCurrentUserMistakes(query({ cause: "trap", status: "open" }));

    expect(result.status === "ready" && result.mistakes).toHaveLength(1);

    expect(result.status === "ready" && result.counts).toStrictEqual({
      byCause: { gap: 1, guess: 0, misread: 0, time: 0, trap: 2, unsorted: 1 },
      fixed: 1,
      open: 3,
      unavailable: 0,
    });
  });

  it("leaves out a subject the learner took out of the plan until it's back", async () => {
    const user = await userFixture();

    const { goal, plan, planItems, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [1, 1],
      userId: user.id,
    });

    const [removed, kept] = skills;
    const finer = await skillFixture();

    const setRemovedAreas = (skippedAreas: string[]) =>
      db
        .update(tables.plans)
        .set({ settings: { skippedAreas } })
        .where(eq(tables.plans.id, plan.id))
        .returning()
        .then(foundRow);

    await Promise.all([
      lessonSkillFixture({ lessonId: planItems[0]?.lessonId ?? "", skillId: finer.id }),
      db
        .update(tables.planItems)
        .set({ status: "done" })
        .where(eq(tables.planItems.id, foundRow(planItems[0]).id)),
      db
        .update(tables.plans)
        .set({
          graph: {
            skills: plannedSkills(
              [removed, kept].map((skill, round) => ({
                ...foundRow(skill),
                area: round === 0 ? "Removed" : "Kept",
                round,
              })),
            ),
          },
        })
        .where(eq(tables.plans.id, plan.id)),
    ]);

    await setRemovedAreas(["Removed"]);
    mockSession(user.id);

    const [inKept, ...inRemoved] = await Promise.all([
      playableMistakeFixture({ skillId: kept?.id, userId: user.id }),
      playableMistakeFixture({ skillId: removed?.id, userId: user.id }),
      mistakeFixture({ skillId: finer.id, status: "fixed", userId: user.id }),
    ]);

    const [withoutSubject, countWithout] = await Promise.all([
      listCurrentUserMistakes(query({ goalId: goal.id })),
      countGoalMistakes({ goalId: goal.id }),
    ]);

    expect(withoutSubject).toMatchObject({
      counts: { fixed: 0, open: 1 },
      mistakes: [{ id: inKept?.id }],
    });

    expect(countWithout).toStrictEqual({ fixed: 0, open: 1, status: "ready" });

    await expect(
      listCurrentUserMistakes(query({ goalId: goal.id, skillId: removed?.id })),
    ).resolves.toMatchObject({ counts: { open: 0 }, mistakes: [] });

    await setRemovedAreas([]);

    const withSubject = await listCurrentUserMistakes(query({ goalId: goal.id }));

    expect(
      withSubject.status === "ready" &&
        withSubject.mistakes.map((mistake) => mistake.id).toSorted(),
    ).toStrictEqual([inKept, ...inRemoved].map((mistake) => mistake?.id).toSorted());
  });

  it("keeps a skill a kept subject teaches too, whichever lesson comes first", async () => {
    const user = await userFixture();

    const { goal, plan, planItems, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [1, 1],
      userId: user.id,
    });

    const [shared, onlyRemoved] = await Promise.all([skillFixture(), skillFixture()]);

    await Promise.all([
      ...planItems.map((item) =>
        lessonSkillFixture({ lessonId: item.lessonId ?? "", skillId: shared.id }),
      ),
      lessonSkillFixture({ lessonId: planItems[0]?.lessonId ?? "", skillId: onlyRemoved.id }),
      db
        .update(tables.planItems)
        .set({ skillId: null })
        .where(eq(tables.planItems.planId, plan.id)),
      db
        .update(tables.plans)
        .set({
          graph: {
            skills: plannedSkills(
              skills.map((skill, round) => ({
                ...skill,
                area: round === 0 ? "Removed" : "Kept",
                round,
              })),
            ),
          },
          settings: { skippedAreas: ["Removed"] },
        })
        .where(eq(tables.plans.id, plan.id)),
    ]);

    mockSession(user.id);

    const [kept] = await Promise.all([
      mistakeFixture({ skillId: shared.id, userId: user.id }),
      mistakeFixture({ skillId: onlyRemoved.id, userId: user.id }),
    ]);

    const result = await listCurrentUserMistakes(query({ goalId: goal.id }));

    expect(result.status === "ready" && result.mistakes.map((mistake) => mistake.id)).toStrictEqual(
      [kept.id],
    );
  });

  it("shows a mistake no goal the learner can open holds in each goal's notebook, and another goal's only in its own", async () => {
    const user = await userFixture();

    const [first, second, archived] = await Promise.all([
      learnerGoalFixture({ itemsPerSkill: 0, rounds: [1], userId: user.id }),
      learnerGoalFixture({ itemsPerSkill: 0, rounds: [1], userId: user.id }),
      learnerGoalFixture({ itemsPerSkill: 0, rounds: [1], userId: user.id }),
    ]);

    await db
      .update(tables.goals)
      .set({ status: "archived" })
      .where(eq(tables.goals.id, archived.goal.id));

    mockSession(user.id);

    const [inFirst, inSecond, outsidePlans, inArchived, outsideFixed] = await Promise.all([
      playableMistakeFixture({ skillId: first.skills[0]?.id, userId: user.id }),
      playableMistakeFixture({ skillId: second.skills[0]?.id, userId: user.id }),
      playableMistakeFixture({ userId: user.id }),
      playableMistakeFixture({ skillId: archived.skills[0]?.id, userId: user.id }),
      playableMistakeFixture({ status: "fixed", userId: user.id }),
    ]);

    const outside = [outsidePlans.id, inArchived.id];

    const ids = async (input: object) => {
      const result = await listCurrentUserMistakes(query(input));
      return result.status === "ready" && result.mistakes.map((mistake) => mistake.id).toSorted();
    };

    await expect(ids({ goalId: first.goal.id, status: "open" })).resolves.toStrictEqual(
      [inFirst.id, ...outside].toSorted(),
    );

    await expect(ids({ goalId: second.goal.id, status: "open" })).resolves.toStrictEqual(
      [inSecond.id, ...outside].toSorted(),
    );

    await expect(ids({ goalId: first.goal.id, status: "fixed" })).resolves.toStrictEqual([
      outsideFixed.id,
    ]);

    await expect(listCurrentUserMistakes(query({ goalId: first.goal.id }))).resolves.toMatchObject({
      availability: { ready: 3 },
      counts: { fixed: 1, open: 3 },
    });

    await expect(countGoalMistakes({ goalId: first.goal.id })).resolves.toStrictEqual({
      fixed: 1,
      open: 3,
      status: "ready",
    });
  });

  it("names the lesson each mistake opens: where it was made, else one teaching its skill", async () => {
    const [user, owner, skill, untaught] = await Promise.all([
      userFixture(),
      userFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const [madeIn, teaching, hidden] = await Promise.all([
      libraryLessonFixture({ title: "Discounts" }),
      libraryLessonFixture({ title: "Percentages" }),
      libraryLessonFixture({ ownerId: owner.id, visibility: "private" }),
    ]);

    const step = await libraryStepFixture({ lessonId: madeIn.id, skillId: skill.id });

    await Promise.all([
      lessonSkillFixture({ lessonId: hidden.id, skillId: skill.id }),
      lessonSkillFixture({ lessonId: teaching.id, skillId: skill.id }),
    ]);

    mockSession(user.id);

    const [onScreen, inPractice, withoutLesson] = await Promise.all([
      mistakeFixture({ skillId: skill.id, stepId: step.id, userId: user.id }),
      mistakeFixture({ skillId: skill.id, userId: user.id }),
      mistakeFixture({ skillId: untaught.id, userId: user.id }),
    ]);

    const result = await listCurrentUserMistakes(query());

    const lessons = new Map(
      result.status === "ready"
        ? result.mistakes.map((mistake) => [mistake.id, mistake.lesson])
        : [],
    );

    expect(lessons).toStrictEqual(
      new Map([
        [onScreen.id, { id: madeIn.id, title: "Discounts" }],
        [inPractice.id, { id: teaching.id, title: "Percentages" }],
        [withoutLesson.id, null],
      ]),
    );
  });
});
