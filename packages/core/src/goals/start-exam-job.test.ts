import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { blueprintStructure, subject } from "../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../library/exams/blueprint-contract";
import { linkGoalToExamBlueprint } from "../library/exams/exam-learners";
import { loadResearchGoal } from "../library/sources/plan-research";
import { readOnboarding } from "../view-models/_test-utils/read-onboarding";
import { answerPathOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { startCoursePath } from "./start-course-goal";

const PROFILE = "Profile";

/** A job whose candidates also pick a profile, as most of its subjects are everyone's. */
const withProfiles = blueprintStructure({
  subjects: [
    subject("Economics"),
    subject("Law", { choiceGroup: PROFILE }),
    subject("Technology", { choiceGroup: PROFILE }),
  ],
});

/** One selection's page, its notice read for each of `readings`. */
async function selectionPage(...readings: { role: string | null; structure?: ExamStructure }[]) {
  const [first, ...others] = readings;
  const name = `Central bank exam ${crypto.randomUUID()}`;
  const stored = await examBlueprintFixture({ ...first, name });

  const rest = await Promise.all(
    others.map((reading) => examBlueprintFixture({ ...reading, examId: stored.examId })),
  );

  const page = await courseFixture({
    examId: stored.examId,
    format: "exam",
    isPublished: true,
    title: name,
    visibility: "public",
  });

  return { name, page, readings: [stored, ...rest] };
}

async function start(courseId: string, job?: string) {
  await signInLearner();
  const started = await startCoursePath({ courseId, input: { job } });

  if (started.status !== "created") {
    throw new Error(`The exam didn't start: ${started.status}`);
  }

  return started.goal;
}

function pick(goalId: string, ...choices: { group: string; subjects: string[] }[]) {
  return answerPathOnboardingQuestion({ goalId, input: { choices, question: "examChoice" } });
}

async function listOwed(goalId: string) {
  const owed = await db.query.followUps.findMany({
    columns: { kind: true },
    where: { key: goalId },
  });

  return owed.map(({ kind }) => kind).toSorted();
}

describe("starting one of an exam's jobs from its page", () => {
  it("plans the job whose button was tapped, and names the goal after it", async () => {
    const { name, page, readings } = await selectionPage({ role: "Auditor" }, { role: "Clerk" });
    const goal = await start(page.id, "Clerk");

    expect(goal).toMatchObject({ displayName: `${name}, Clerk`, examBlueprintId: readings[1]?.id });

    const { examChoices, steps } = await readOnboarding(goal.id);

    expect(examChoices).toStrictEqual([]);
    expect(steps).not.toContain("examChoice");
    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: false });
  });

  it("asks which one before anything is planned when the start didn't say", async () => {
    const { name, page, readings } = await selectionPage({ role: "Auditor" }, { role: "Clerk" });

    // An old link can name a job the exam no longer has.
    const goal = await start(page.id, "Driver");
    const asked = await readOnboarding(goal.id);

    expect(goal.examBlueprintId).toBeNull();
    expect(asked.required).toContain("examChoice");

    expect(asked.examChoices).toMatchObject([
      {
        group: name,
        options: [{ name: "Auditor" }, { name: "Clerk" }],
        required: true,
        subjects: [],
      },
    ]);

    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: true });

    await pick(goal.id, { group: name, subjects: ["Clerk"] });
    const answered = await readOnboarding(goal.id);

    expect(answered.goal).toMatchObject({
      displayName: `${name}, Clerk`,
      examBlueprintId: readings[1]?.id,
    });

    expect(answered.steps).not.toContain("examChoice");
    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: false });
    await expect(listOwed(goal.id)).resolves.toContain("researchGoal");
  });

  it("shows the job they picked when they go Back, and moves the plan to another one", async () => {
    const { name, page, readings } = await selectionPage(
      { role: "Clerk" },
      { role: "Auditor", structure: withProfiles },
    );

    const goal = await start(page.id);
    await pick(goal.id, { group: name, subjects: ["Clerk"] });

    await expect(readOnboarding(goal.id)).resolves.toMatchObject({
      examChoices: [{ group: name, subjects: ["Clerk"] }],
    });

    const skill = await skillFixture();

    await db
      .update(tables.plans)
      .set({ graph: { skills: plannedSkills([skill]) } })
      .where(eq(tables.plans.goalId, goal.id));

    const research = foundRow((await loadResearchGoal(goal.id)) ?? undefined);

    await pick(goal.id, { group: name, subjects: ["Auditor"] });

    // The research the first pick started is over only now, and theirs is the other job.
    await expect(
      linkGoalToExamBlueprint({
        examBlueprintId: readings[0]?.id ?? "",
        goalId: goal.id,
        job: research.job,
        replaces: research.examBlueprintId,
      }),
    ).resolves.toBe(false);

    // The auditor's own choice is asked beside the jobs, so a wrong pick can still be changed.
    const moved = await readOnboarding(goal.id);

    expect(moved.goal).toMatchObject({
      displayName: `${name}, Auditor`,
      examBlueprintId: readings[1]?.id,
    });

    expect(moved.steps).toContain("examChoice");

    expect(moved.examChoices).toMatchObject([
      { group: name, replacesOthers: true, subjects: ["Auditor"] },
      { group: PROFILE, subjects: [] },
    ]);

    await expect(listOwed(goal.id)).resolves.toContain("rebuildGoalCurriculum");

    await pick(goal.id, { group: PROFILE, subjects: ["Law"] });

    await expect(readOnboarding(goal.id)).resolves.toMatchObject({
      examChoices: [
        { group: name, subjects: ["Auditor"] },
        { group: PROFILE, subjects: ["Law"] },
      ],
    });
  });

  it("starts the second job tapped on a page whose learner studies in another language", async () => {
    const { page, readings } = await selectionPage({ role: "Clerk" }, { role: "Engineer" });
    const family = foundRow(await db.insert(tables.courseFamilies).values({}).returning());

    await db
      .update(tables.courses)
      .set({ familyId: family.id })
      .where(eq(tables.courses.id, page.id));

    await Promise.all([
      courseFixture({
        examId: page.examId,
        familyId: family.id,
        format: "exam",
        isPublished: true,
        language: "pt",
        visibility: "public",
      }),
      ...readings.map(({ id }) =>
        db
          .insert(tables.examBlueprintWords)
          .values({
            examBlueprintId: id,
            language: "pt",
            words: { Clerk: "Escriturário", Engineer: "Engenheiro" },
          }),
      ),
    ]);

    await start(page.id, "Clerk");

    await expect(
      startCoursePath({ courseId: page.id, input: { job: "Engineer", language: "pt" } }),
    ).resolves.toMatchObject({ goal: { examBlueprintId: readings[1]?.id }, status: "created" });
  });

  it("takes the option that is the whole job in a notice read for all of them", async () => {
    const jobs = blueprintStructure({
      subjects: ["Clerk", "Psychologist"].map((job) => subject(job, { choiceGroup: "Job" })),
    });

    const { name, page, readings } = await selectionPage({ role: null, structure: jobs });
    await signInLearner();

    // Left before saying which job, then a job's own button: the same plan, never a second one.
    const unsaid = await startCoursePath({ courseId: page.id, input: {} });

    await expect(
      startCoursePath({ courseId: page.id, input: { job: "Clerk" } }),
    ).resolves.toMatchObject({
      goal: { id: unsaid.status === "created" ? unsaid.goal.id : "" },
      status: "existing",
    });

    const goal = await start(page.id, "Psychologist");

    expect(goal).toMatchObject({
      displayName: `${name}, Psychologist`,
      examBlueprintId: readings[0]?.id,
    });

    const { settings } = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    expect(settings).toMatchObject({ examChoices: [{ group: "Job", subjects: ["Psychologist"] }] });
    await expect(readOnboarding(goal.id)).resolves.toMatchObject({ required: [] });

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: readings[0]?.id ?? "",
        language: "pt",
        words: { Clerk: "Escriturário", Job: "Cargo", Psychologist: "Psicólogo" },
      });

    // The same job from an app in another language is the plan they have.
    await expect(
      startCoursePath({ courseId: page.id, input: { job: "Psychologist", language: "pt" } }),
    ).resolves.toMatchObject({ goal: { id: goal.id }, status: "existing" });
  });
});
