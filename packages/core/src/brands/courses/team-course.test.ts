import { writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { pressAsOwner, signInAs } from "../../_test-utils/brand-member";
import { loadLessonSpecInputs } from "../../library/curriculum/lesson-spec-inputs";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { getGoalPath } from "../../plans/get-goal-plan";
import { getPathLink } from "../../plans/get-plan-link";
import { getBrandPerson } from "../people/get-brand-person";
import { listBrandPeople } from "../people/list-brand-people";
import {
  SECRET,
  findWordsKept,
  splitJsonColumns,
  studied,
  teamCourse,
} from "./_test-utils/team-course";
import { startTeamCourse } from "./start-team-course";

/** Where someone still on the team keeps copies of its words. */
const WORDS_COPIED_IN = [
  "learner_sayings",
  "learning_events",
  "lesson_questions",
  "library_lessons",
  "memory_facts",
  "mistake_practice_rounds",
  "mistakes",
  "model_grades",
  "plan_change_snapshots",
  "plan_changes",
  "plan_items",
  "saved_lessons",
  "saved_mind_maps",
  "step_example_lines",
  "study_session_blocks",
  "study_sessions",
];

/** The JSON columns of a person's rows that never copy a lesson's words, by why. */
const NO_TEAM_WORDS: Record<string, readonly string[]> = {
  "A certificate is made to be shown, and stays its owner's": ["certificates.details"],
  "A course, a lesson or a map of their own": [
    "courses.landing_page",
    "library_chapters.tools",
    "library_lessons.held_back_drafts",
    "library_lessons.spec",
    "library_lessons.staged_summary",
    "library_lessons.summary",
    "mind_maps.structure",
  ],
  "A team course is for no exam": [
    "exam_blueprints.edition",
    "exam_blueprints.structure",
    "exam_blueprints.topic_frequency",
    "goals.requested_mock",
    "mock_exams.conditions",
    "mock_exams.listening_plays",
    "mock_exams.result",
    "mock_exams.verdicts",
  ],
  "A team course teaches no language": [
    "language_conversations.feedback",
    "language_conversations.scenario",
    "language_skill_levels.living_plan_window",
    "learner_call_scenarios.content",
    "mistake_patterns.content",
    "spoken_takes.context",
    "spoken_takes.words",
  ],
  "At a Teams company, which a page's team isn't": [
    "practice_lines.marks",
    "practice_runs.page",
    "practice_runs.result",
    "teams_own_answers.answer",
    "teams_own_parts.place",
  ],
  "Goes with the plan of the course": [
    "evaluation_runs.answers",
    "evaluation_runs.input",
    "goals.details",
    "goals.living_plan_window",
    "goals.opening_skill",
    "plan_items.facts",
    "plans.graph",
    "plans.settings",
    "test_outs.questions",
  ],
  "Holds ids, settings or what's left to run": [
    "feedback.context",
    "follow_ups.input",
    "learning_events.content_ids",
    "learning_events.place",
    "memory_facts.source_ref",
    "skill_tests.questions",
    "sources.reuse_policy",
  ],
  "What they wrote, answered or uploaded": [
    "attempts.answer",
    "goal_understandings.result",
    "lesson_questions.tool_offer",
    "media_assets.scene",
    "memory_facts.profile_answer",
    "onboarding_drafts.clarifications",
    "onboarding_drafts.understanding",
    "skill_tests.heard",
    "sources.structure",
  ],
};

describe(startTeamCourse, () => {
  it("writes from the team's documents, for the team alone", async () => {
    const { answer, organizationId } = await teamCourse();

    const { material } = await loadLessonDocuments({
      chapterId: answer.chapterId,
      courseId: answer.courseId,
      lessonId: answer.lessonIds[0] ?? "",
      query: "Lend a bike",
    });

    // The lesson teaches what the document says, not only what it doesn't contradict.
    expect(material.map((page) => page.text)).toStrictEqual([SECRET]);
    expect(JSON.stringify(vi.mocked(writeTeamPath).mock.lastCall)).toContain(SECRET);

    expect(vi.mocked(writeTeamPath).mock.lastCall?.[0].analytics).toMatchObject({
      contentScope: "personal",
    });

    await expect(loadLessonSpecInputs(answer.lessonIds[0] ?? "")).resolves.toMatchObject({
      prompt: { material: expect.stringContaining(SECRET), team: "Papertrail Ledger" },
    });

    const team = { organizationId, ownerId: null, visibility: "private" };

    const [course, chapter, lessons, skills] = await Promise.all([
      db.query.courses.findFirst({ where: { id: answer.courseId } }).then(foundRow),
      db.query.chapters.findFirst({ where: { id: answer.chapterId } }).then(foundRow),
      db.query.lessons.findMany({ where: { id: { in: [...answer.lessonIds] } } }),
      db.query.skills.findMany({ where: { lessons: { lessonId: { in: [...answer.lessonIds] } } } }),
    ]);

    expect(course).toMatchObject({ organizationId, userId: null, visibility: "private" });

    const written = [chapter, ...lessons, ...skills].map((row) => ({
      organizationId: row.organizationId,
      ownerId: row.ownerId,
      visibility: row.visibility,
    }));

    expect(written).toStrictEqual(Array.from({ length: 5 }, () => team));
  });

  it("can't teach a language, whose words would be spoken aloud from public files", async () => {
    const { answer } = await teamCourse();

    await expect(
      db
        .update(tables.courses)
        .set({ targetLanguage: "it" })
        .where(eq(tables.courses.id, answer.courseId))
        .returning()
        .then(foundRow),
    ).rejects.toMatchObject({ cause: { constraint: "courses_team_teaches_no_language" } });
  });

  it("opens for its members only", async () => {
    const { answer, organizationId, teammate } = await teamCourse();
    const elsewhere = await brandSiteFixture();
    const input = { courseId: answer.courseId, organizationId };

    await signInAs(elsewhere.owner);

    await expect(startTeamCourse(input)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(teammate.user);
    const started = await startTeamCourse(input);

    expect(started).toMatchObject({ needsConsent: true, status: "created" });

    await expect(startTeamCourse(input)).resolves.toMatchObject({
      goal: "goal" in started ? started.goal : null,
      status: "existing",
    });

    const { goalId, id: planId } = foundRow(
      await db.query.plans.findFirst({ where: { goal: { organizationId } } }),
    );

    await expect(getPathLink(planId)).resolves.toStrictEqual({ status: "notFound" });
    await expect(getGoalPath(goalId)).resolves.toMatchObject({ plan: { shareable: false } });
  });

  it("leaves a customer of the same company a plan they can share", async () => {
    const { answer, organization } = await brandSiteFixture();
    const user = await userFixture();

    const goal = await goalFixture({
      organizationId: organization.id,
      primaryCourseId: answer.course.id,
      userId: user.id,
    });

    const plan = await planFixture({ goalId: goal.id });
    await signInAs(user);

    await expect(getPathLink(plan.id)).resolves.toMatchObject({ status: "ready" });
    await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { shareable: true } });
  });

  it("shows the company what a teammate studies only once they agree to it, like anyone's", async () => {
    const { answer, organizationId, owner, teammate } = await teamCourse();
    const { id: personId } = teammate.user;

    await signInAs(teammate.user);
    await startTeamCourse({ courseId: answer.courseId, organizationId });
    await signInAs(owner);

    const { title } = foundRow(
      await db.query.courses.findFirst({ where: { id: answer.courseId } }),
    );

    await expect(getBrandPerson({ organizationId, personId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(listBrandPeople({ organizationId })).resolves.toMatchObject({
      people: [],
      unnamed: 1,
    });

    const person = { consentedAt: new Date() };

    await db
      .insert(tables.brandPeople)
      .values({ ...person, organizationId, userId: personId })
      .onConflictDoUpdate({
        set: person,
        target: [tables.brandPeople.organizationId, tables.brandPeople.userId],
      });

    await expect(listBrandPeople({ organizationId })).resolves.toMatchObject({
      people: [{ id: personId, learning: { title } }],
    });
  });

  it("is gone the moment someone leaves, for them alone", async () => {
    const { answer, organizationId, owner, teammate } = await teamCourse();
    const input = { courseId: answer.courseId, organizationId };

    await signInAs(owner);
    await startTeamCourse(input);
    await signInAs(teammate.user);
    await startTeamCourse(input);

    const [lessonId = ""] = answer.lessonIds;
    const { id: stepId } = await libraryStepFixture({ lessonId });

    await Promise.all(
      [owner, teammate.user].map((user) =>
        studied({ chapterId: answer.chapterId, lessonId, stepId, userId: user.id }),
      ),
    );

    // A new one that copies a lesson's words goes in `studied`, and is cleared as they leave.
    const { empty } = await splitJsonColumns({ userId: teammate.user.id, words: SECRET });

    expect(empty).toStrictEqual(Object.values(NO_TEAM_WORDS).flat().toSorted());

    await expect(
      pressAsOwner({
        action: { input: { memberId: teammate.member.id }, kind: "removeMember" },
        organizationId,
        owner,
      }),
    ).resolves.toMatchObject({ status: "done" });

    await expect(db.query.goals.findMany({ where: { organizationId } })).resolves.toMatchObject([
      { userId: owner.id },
    ]);

    // Everything they did stays theirs, with the team's words out of it wherever they were copied.
    await expect(findWordsKept({ userId: teammate.user.id, words: SECRET })).resolves.toStrictEqual(
      [],
    );

    await expect(findWordsKept({ userId: owner.id, words: SECRET })).resolves.toStrictEqual(
      WORDS_COPIED_IN,
    );

    const userId = teammate.user.id;

    await expect(
      Promise.all([
        db.$count(tables.learningEvents, eq(tables.learningEvents.userId, userId)),
        db.$count(tables.modelGrades, eq(tables.modelGrades.userId, userId)),
        db.$count(tables.studySessions, eq(tables.studySessions.userId, userId)),
      ]),
    ).resolves.toStrictEqual([4, 3, 1]);

    await signInAs(teammate.user);

    await expect(startTeamCourse(input)).resolves.toStrictEqual({ status: "notFound" });
  });
});
