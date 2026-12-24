import { found, prisma } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { assert, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { getLanguageUnitView } from "./get-language-unit-view";

describe("a language unit's page", () => {
  it("points a unit at the one the plan teaches after it, and the last at none", async () => {
    const { arriving, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    const [first, last] = await Promise.all([
      getLanguageUnitView({ chapterId: arriving.id }),
      getLanguageUnitView({ chapterId: renting.id }),
    ]);

    expect(first).toMatchObject({ unit: { unit: { nextChapterId: renting.id, position: 1 } } });
    expect(last).toMatchObject({ unit: { unit: { nextChapterId: null, position: 2 } } });
  });

  it("waits after a failed unit test until a lesson in that unit is studied", async () => {
    freezeClock();
    const { goal, lessons, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    const skill = await skillFixture();

    await Promise.all(
      lessons
        .slice(2)
        .map((lesson) => lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id })),
    );

    // Subtracting a minute could cross the learner's midnight and invalidate the failed-today setup.
    await learningEventFixture({
      contentIds: { chapterId: renting.id, testOutPassed: "false" },
      correctAnswers: 1,
      endedAt: new Date(),
      goalId: goal.id,
      incorrectAnswers: 7,
      kind: "questions",
      lessonKind: "testOut",
      userId: user.id,
    });

    await expect(getLanguageUnitView({ chapterId: renting.id })).resolves.toMatchObject({
      unit: { canTestOut: false },
    });

    vi.setSystemTime(Date.now() + 60_000);
    await learningEventFixture({ contentIds: { lessonId: lessons[2]?.id }, userId: user.id });

    await expect(getLanguageUnitView({ chapterId: renting.id })).resolves.toMatchObject({
      unit: { canTestOut: true },
    });
  });

  it("offers no test once every planned lesson in the unit is done, even when another unit shares its skills", async () => {
    const { items, lessons, renting, skills, user } = await languageGoalFixture();
    mockSession(user.id);

    assert(items[0]);

    await Promise.all([
      chapterLessonFixture({ chapterId: renting.id, lessonId: lessons[0]?.id ?? "" }),
      prisma.orm.public.PlanItem.where((row) =>
        row.id.in([items[2]?.id ?? "", items[3]?.id ?? ""]),
      ).updateAndCount({ completedAt: new Date(), status: "done" }),
      found(
        prisma.orm.public.PlanItem.where({ id: items[0].id }).updateAll({ skillId: skills[2]?.id }),
      ),
    ]);

    await expect(getLanguageUnitView({ chapterId: renting.id })).resolves.toMatchObject({
      unit: {
        canTestOut: false,
        lessons: [
          { done: true, plan: "planned" },
          { done: true, plan: "planned" },
          { done: false, plan: "notPlanned" },
        ],
      },
    });
  });

  it("lists its lessons with their minutes and whether they're written, and keeps the summaries the finished ones left", async () => {
    const { items, lessons, renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const done = lessons[2];
    const next = lessons[3];

    assert(done);
    assert(next);
    assert(items[2]);

    await Promise.all([
      found(
        prisma.orm.public.Lesson.where({ id: done.id }).updateAll({
          contentStatus: "completed",
          estimatedMinutes: 6,
          summary: { ideas: [{ text: "Rent é o aluguel." }] },
        }),
      ),
      found(
        prisma.orm.public.Lesson.where({ id: next.id }).updateAll({
          estimatedMinutes: 4,
          summary: { ideas: [{ text: "Not read yet." }] },
        }),
      ),
      found(
        prisma.orm.public.PlanItem.where({ id: items[2].id }).updateAll({
          completedAt: new Date(),
          status: "done",
        }),
      ),
    ]);

    const result = await getLanguageUnitView({ chapterId: renting.id });
    const unit = result.status === "ready" ? result.unit : null;

    expect(unit?.lessons).toStrictEqual([
      {
        done: true,
        lessonId: done?.id,
        minutes: 5,
        plan: "planned",
        state: "done",
        title: done?.title,
        written: true,
      },
      {
        done: false,
        lessonId: next?.id,
        minutes: 3,
        plan: "planned",
        state: "next",
        title: next?.title,
        written: false,
      },
    ]);

    expect(unit?.summaries).toStrictEqual([
      { ideas: ["Rent é o aluguel."], lessonId: done?.id, title: done?.title },
    ]);
  });

  it("offers the words due to be said again", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);

    // Organization-wide words need a unique identity to isolate this test.
    const spoken = `rent-${crypto.randomUUID()}`;
    const org = await aiOrganizationFixture();

    const word = await wordFixture({ organizationId: org.id, targetLanguage: "en", word: spoken });

    await pronunciationReviewFixture({ userId: user.id, wordId: word.id });

    await expect(getLanguageUnitView({ chapterId: renting.id })).resolves.toMatchObject({
      status: "ready",
      unit: { pronunciation: { count: 1, words: [spoken] } },
    });
  });

  it("follows the goal the learner chose when another goal for the language changed more recently", async () => {
    const { goal, items, lessons, renting, user } = await languageGoalFixture();
    const other = await languageGoalFixture({ userId: user.id });
    mockSession(user.id);

    assert(items[2]);

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: other.goal.id }).updateAll({ updatedAt: new Date() }),
      ),
      found(
        prisma.orm.public.PlanItem.where({ id: items[2].id }).updateAll({
          completedAt: new Date(),
          status: "done",
        }),
      ),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    const result = await getLanguageUnitView({ chapterId: renting.id });

    expect(result).toMatchObject({
      status: "ready",
      unit: {
        canTestOut: true,
        goalId: goal.id,
        lessons: [
          { lessonId: lessons[2]?.id, state: "done" },
          { lessonId: lessons[3]?.id, state: "next" },
        ],
        unit: { position: 2 },
      },
    });
  });
});
