import { and, found, prisma } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { noticeSubjects } from "../library/curriculum/prune-notice-skills";
import { examStructureSchema } from "../library/exams/blueprint-contract";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { followNoticeReading, noticeWaitFixture } from "./_test-utils/notice-landing";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { readPlanScreen } from "./_test-utils/read-plan-screen";
import { seenQuote } from "./_test-utils/seen-quote";
import { applyNoticeGraph } from "./apply-notice-graph";
import { createGoalPath } from "./create-goal-plan";
import { proposeNoticeChange, repairNoticePlan } from "./notice-plan-change";
import { claimNoticeLanding, isNoticeLandingExpiredError } from "./notice-wait";
import { decidePathChange } from "./path/decide-path-change";
import { type PlanGraph, parsePlanGraph } from "./path/plan-state";
import { NOTICE_SOURCE } from "./plan-change-contract";

/** A Monday in 2020, before the learning events other tests write. */
const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";

const citation = { passage: "", sourceId: "notice" };

const WAIT_RAN_OUT_MS = 10 * 60 * 1000;

function examBlueprint({ days, year }: { days: string[]; year: number }) {
  return examBlueprintFixture({
    edition: {
      check: null,
      citations: [],
      dates: days.map((date) => ({ citation, date, kind: "exam", label: "Exam", startTime: null })),
      noticeUrl: null,
      questionCount: null,
      sourceHash: null,
      timeZone: null,
      year,
    },
  });
}

async function plannedExam({
  days,
  graph,
  targetDate,
  year,
}: {
  days: string[];
  graph?: PlanGraph;
  targetDate: string | null;
  year: number;
}) {
  const [user, blueprint, library] = await Promise.all([
    userFixture(),
    examBlueprint({ days, year }),
    planLibraryFixture({ skills: [{ lessons: 1 }, { lessons: 1 }] }),
  ]);

  const { goal } = await unplannedGoalFixture({
    details: { examName: "Test Exam" },
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: TODAY },
    targetDate: targetDate ? new Date(`${targetDate}T00:00:00Z`) : null,
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: graph ?? library.graph });

  return { blueprint, goal, library, user };
}

function toDate(date: string) {
  return { citation, date, kind: "exam", label: "Exam", startTime: null };
}

/** An exam on the organizer's days, planned before anyone knew them. */
async function plannedOfficialExam() {
  const [user, blueprint, library] = await Promise.all([
    userFixture(),
    examBlueprint({ days: [], year: 2020 }),
    planLibraryFixture({ skills: [{ lessons: 1 }, { lessons: 1 }] }),
  ]);

  const { goal } = await unplannedGoalFixture({
    details: { examDay: "official", examName: "Test Exam", examYear: 2020 },
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: TODAY },
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  return { blueprint, goal };
}

function setEdition({
  blueprintId,
  days,
  expectedFrom,
}: {
  blueprintId: string;
  days: string[];
  expectedFrom: string[];
}) {
  return found(
    prisma.orm.public.ExamBlueprint.where({ id: blueprintId }).updateAll({
      edition: {
        check: null,
        citations: [],
        dates: days.map((date) => toDate(date)),
        expectedFrom: {
          checkedAt: NOW.toISOString(),
          dates: expectedFrom.map((date) => toDate(date)),
        },
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2020,
      },
    }),
  );
}

async function readTargetDate(goalId: string): Promise<string | null> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow();
  return goal.targetDate?.toISOString().slice(0, 10) ?? null;
}

function findProposals(goalId: string) {
  return prisma.orm.public.PlanChange.where((row) =>
    and(
      row.plan.some((entry) => entry.goalId.eq(goalId)),
      row.status.eq("proposed"),
    ),
  ).all();
}

async function decide({
  changeId,
  goalId,
  status,
}: {
  changeId: string;
  goalId: string;
  status: "applied" | "declined";
}) {
  return decidePathChange({
    changeId,
    decision: { quote: await seenQuote(changeId), status, timeZone: "UTC" },
    goalId,
  });
}

describe(proposeNoticeChange, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date(`${TODAY}T00:00:00Z`),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("proposes the notice's exam day to a plan counting down to another, and moves it only on Apply", async () => {
    const { goal } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-20");

    const [proposal] = await findProposals(goal.id);

    expect(proposal?.payload).toMatchObject({
      operations: [{ estimated: false, kind: "setNoticeDate", targetDate: "2020-11-08" }],
      source: "notice",
    });

    await expect(
      decide({ changeId: proposal?.id ?? "", goalId: goal.id, status: "applied" }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-08");
  });

  it("remembers Keep mine: the day the learner kept their date over isn't proposed again", async () => {
    const { goal } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    await proposeNoticeChange({ goalId: goal.id });
    const [proposal] = await findProposals(goal.id);

    await decide({ changeId: proposal?.id ?? "", goalId: goal.id, status: "declined" });

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("none");
    await expect(findProposals(goal.id)).resolves.toHaveLength(0);
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-20");
  });

  it("never proposes an estimated day over the goal's date, nor a day it already has", async () => {
    const estimated = await plannedExam({
      days: ["2019-11-03"],
      targetDate: "2020-12-20",
      year: 2019,
    });

    const sameDay = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-11-08",
      year: 2020,
    });

    await expect(proposeNoticeChange({ goalId: estimated.goal.id })).resolves.toBe("none");
    await expect(proposeNoticeChange({ goalId: sameDay.goal.id })).resolves.toBe("none");
  });

  it("moves a date the plan took from the notice to a better estimate of its sitting without asking", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2019-11-03"],
      targetDate: null,
      year: 2019,
    });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-01");

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        edition: {
          check: null,
          citations: [],
          dates: [{ citation, date: "2019-11-10", kind: "exam", label: "Exam", startTime: null }],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2019,
        },
      }),
    );

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-01");

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("none");
    await expect(findProposals(goal.id)).resolves.toHaveLength(0);
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-08");
  });

  it("offers a seen plan with no date its expected day, then takes the official day of that sitting without asking", async () => {
    const { blueprint, goal } = await plannedOfficialExam();

    await expect(readTargetDate(goal.id)).resolves.toBeNull();

    await setEdition({ blueprintId: blueprint.id, days: [], expectedFrom: ["2019-11-07"] });

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");

    const [proposal] = await findProposals(goal.id);

    expect(proposal?.payload).toMatchObject({
      operations: [{ estimated: true, kind: "setNoticeDate", targetDate: "2020-11-05" }],
    });

    await decide({ changeId: proposal?.id ?? "", goalId: goal.id, status: "applied" });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-05");

    await setEdition({
      blueprintId: blueprint.id,
      days: ["2020-11-10"],
      expectedFrom: ["2019-11-07"],
    });

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("none");
    await expect(findProposals(goal.id)).resolves.toHaveLength(0);
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-10");
  });

  it("asks before moving an expected day to an official one weeks away", async () => {
    const { blueprint, goal } = await plannedOfficialExam();

    await setEdition({ blueprintId: blueprint.id, days: [], expectedFrom: ["2019-11-07"] });
    await proposeNoticeChange({ goalId: goal.id });
    const [first] = await findProposals(goal.id);
    await decide({ changeId: first?.id ?? "", goalId: goal.id, status: "applied" });

    await setEdition({
      blueprintId: blueprint.id,
      days: ["2020-12-03"],
      expectedFrom: ["2019-11-07"],
    });

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-05");

    const [proposal] = await findProposals(goal.id);

    expect(proposal?.payload).toMatchObject({
      operations: [{ estimated: false, kind: "setNoticeDate", targetDate: "2020-12-03" }],
    });
  });

  it("follows the notice's day without asking when it's read before the learner saw the plan", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2019-11-03"],
      targetDate: null,
      year: 2019,
    });

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        edition: {
          check: null,
          citations: [],
          dates: [{ citation, date: "2020-11-15", kind: "exam", label: "Exam", startTime: null }],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2020,
        },
      }),
    );

    await followNoticeReading({ goalId: goal.id, graph: library.graph });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-15");
    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("none");
  });

  it("leaves the plan as it was when a notice's reading lands after the reveal stopped waiting", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2019-11-03"],
      targetDate: null,
      year: 2019,
    });

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        edition: {
          check: null,
          citations: [],
          dates: [{ citation, date: "2020-11-15", kind: "exam", label: "Exam", startTime: null }],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2020,
        },
      }),
    );

    await noticeWaitFixture({ goalId: goal.id });

    await expect(claimNoticeLanding({ goalId: goal.id })).resolves.toBe(true);

    const [before, date] = await Promise.all([
      prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
      readTargetDate(goal.id),
    ]);

    vi.setSystemTime(new Date(NOW.getTime() + WAIT_RAN_OUT_MS));

    await expect(
      createGoalPath({ followNotice: true, goalId: goal.id, graph: library.graph }),
    ).rejects.toSatisfy(isNoticeLandingExpiredError);

    await expect(
      prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ inputVersion: before.inputVersion, version: before.version });

    await expect(readTargetDate(goal.id)).resolves.toBe(date);
  });

  it("asks before a notice read before the reveal moves the exam out of the month the learner said", async () => {
    const [user, blueprint, library] = await Promise.all([
      userFixture(),
      examBlueprintFixture(),
      planLibraryFixture({ skills: [{ lessons: 1 }, { lessons: 1 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({
      details: { examMonth: 12, examName: "Test Exam", examYear: 2020 },
      examBlueprintId: blueprint.id,
      kind: "exam",
      settings: { startDate: TODAY },
      userId: user.id,
    });

    mockSession(user.id);
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-01");

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        edition: {
          check: null,
          citations: [],
          dates: [{ citation, date: "2020-11-08", kind: "exam", label: "Exam", startTime: null }],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2020,
        },
      }),
    );

    await followNoticeReading({ goalId: goal.id, graph: library.graph });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-01");

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");

    const [proposal] = await findProposals(goal.id);

    expect(proposal?.payload).toMatchObject({
      operations: [{ estimated: false, kind: "setNoticeDate", targetDate: "2020-11-08" }],
    });

    await decide({ changeId: proposal?.id ?? "", goalId: goal.id, status: "applied" });

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-11-08");
  });

  it("never asks again about a notice day the learner was offered and kept their month over", async () => {
    const [user, blueprint, library] = await Promise.all([
      userFixture(),
      examBlueprint({ days: ["2020-11-08"], year: 2020 }),
      planLibraryFixture({ skills: [{ lessons: 1 }, { lessons: 1 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({
      details: {
        examMonth: 12,
        examName: "Test Exam",
        examYear: 2020,
        offeredNoticeDay: "2020-11-08",
      },
      examBlueprintId: blueprint.id,
      kind: "exam",
      settings: { startDate: TODAY },
      userId: user.id,
    });

    mockSession(user.id);
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    await expect(findProposals(goal.id)).resolves.toHaveLength(0);
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-01");

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        edition: {
          check: null,
          citations: [],
          dates: [{ citation, date: "2020-11-15", kind: "exam", label: "Exam", startTime: null }],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2020,
        },
      }),
    );

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");
  });

  it("replaces a notice change still waiting with the newest one", async () => {
    const { blueprint, goal } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    await proposeNoticeChange({ goalId: goal.id });

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        edition: {
          check: null,
          citations: [],
          dates: [{ citation, date: "2020-11-15", kind: "exam", label: "Exam", startTime: null }],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2020,
        },
      }),
    );

    await proposeNoticeChange({ goalId: goal.id });

    const proposals = await findProposals(goal.id);

    expect(proposals.map((change) => change.payload)).toMatchObject([
      { operations: [{ estimated: false, kind: "setNoticeDate", targetDate: "2020-11-15" }] },
    ]);

    await expect(
      prisma.orm.public.PlanChange.where((row) =>
        and(
          row.id.notIn(proposals.map((change) => change.id)),
          row.plan.some((entry) => entry.goalId.eq(goal.id)),
        ),
      )
        .select("status")
        .all(),
    ).resolves.toStrictEqual([{ status: "replaced" }]);
  });

  it("follows a late notice once, retaining plan-only additions, completed work and the learner's date", async () => {
    const [library, extra, added] = await Promise.all([
      planLibraryFixture({ skills: [{ lessons: 1 }, { lessons: 1 }] }),
      skillFixture({ name: "Setup lesson" }),
      skillFixture({ name: "Compare antibody types" }),
    ]);

    const [first, outside] = library.graph.skills;

    if (!first || !outside) {
      throw new Error("The library needs two skills");
    }

    const extraSkill = { ...first, area: "Setup", name: extra.name, skillId: extra.id };

    const { blueprint, goal } = await plannedExam({
      days: ["2020-11-08"],
      graph: { ...library.graph, skills: [first, { ...outside, area: "English" }, extraSkill] },
      targetDate: "2020-12-20",
      year: 2020,
    });

    const before = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    const done = await prisma.orm.public.PlanItem.where({
      planId: before.id,
      skillId: outside.skillId,
    }).firstOrThrow();

    await found(
      prisma.orm.public.PlanItem.where({ id: done.id }).updateAll({
        completedAt: NOW,
        status: "done",
      }),
    );

    const reading = {
      blueprintId: blueprint.id,
      droppedSkillIds: [outside.skillId],
      goalId: goal.id,
      graph: {
        skills: [
          { ...first, area: "Immunology", topics: ["1 Antibodies"] },
          { ...first, area: "Immunology", name: added.name, skillId: added.id },
        ],
      },
    };

    await expect(applyNoticeGraph(reading)).resolves.toBe(true);

    await applyNoticeGraph(reading);

    const after = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    expect(parsePlanGraph(after.graph).skills.map((skill) => skill.skillId)).toStrictEqual([
      first.skillId,
      added.id,
      extra.id,
    ]);

    await expect(prisma.orm.public.PlanItem.where({ id: done.id }).first()).resolves.toMatchObject({
      status: "done",
    });

    await expect(
      prisma.orm.public.PlanChange.where({ kind: "noticeChanged", planId: before.id }).all(),
    ).resolves.toMatchObject([
      {
        payload: { pathEffect: { topics: expect.arrayContaining(["English"]) } },
        status: "applied",
      },
    ]);

    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-20");
    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");

    await expect(findProposals(goal.id)).resolves.toMatchObject([
      {
        payload: {
          operations: [{ estimated: false, kind: "setNoticeDate", targetDate: "2020-11-08" }],
        },
      },
    ]);
  });

  it("repairs a stored plan without using a plan-only addition as a notice root", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    const [finance, logic] = library.graph.skills;

    if (!finance || !logic) {
      throw new Error("The library needs two skills");
    }

    const setup = await skillFixture({ name: "Use the learner's setup" });

    const setupSkill = {
      ...finance,
      area: "Tools",
      name: setup.name,
      skillId: setup.id,
      topics: [],
    };

    const graph = {
      ...library.graph,
      skills: [
        { ...finance, area: "Finance", topics: ["Budget laws"] },
        { ...logic, area: "Logic", topics: [] },
        setupSkill,
      ],
    };

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            { citation, name: "Finance", questions: 1, topics: ["Budget laws"], weight: 1 },
          ],
        },
      }),
    );

    await createGoalPath({ goalId: goal.id, graph });

    const plan = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    await planChangeFixture({
      payload: { operations: [{ kind: "addSkills", skills: [setupSkill] }], source: "learner" },
      planId: plan.id,
      status: "applied",
    });

    await expect(applyNoticeGraph({ blueprintId: blueprint.id, goalId: goal.id })).resolves.toBe(
      true,
    );

    await expect(applyNoticeGraph({ blueprintId: blueprint.id, goalId: goal.id })).resolves.toBe(
      false,
    );

    const after = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    expect(parsePlanGraph(after.graph).skills.map((skill) => skill.skillId)).toStrictEqual([
      finance.skillId,
      setup.id,
    ]);
  });

  it("drops the skills a graph correction removed, except one the learner added, even after a later fix, and says what left", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    const [budgets, taxes] = library.graph.skills;

    if (!budgets || !taxes) {
      throw new Error("The library needs two skills");
    }

    const setup = await skillFixture({ name: "Use the learner's setup" });

    const setupSkill = {
      ...budgets,
      area: "Tools",
      name: setup.name,
      skillId: setup.id,
      topics: [],
    };

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation,
              name: "Finance",
              questions: 1,
              topics: ["Budget laws", "Taxes"],
              weight: 1,
            },
          ],
        },
      }),
    );

    await createGoalPath({
      goalId: goal.id,
      graph: {
        ...library.graph,
        skills: [
          { ...budgets, area: "Finance", topics: ["Budget laws"] },
          { ...taxes, area: "Finance", topics: ["Taxes"] },
          setupSkill,
        ],
      },
    });

    const plan = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    await planChangeFixture({
      payload: { operations: [{ kind: "addSkills", skills: [setupSkill] }], source: "learner" },
      planId: plan.id,
      status: "applied",
    });

    // A later fix to the same exam changed the shared graph after this repair read it.
    await prisma.orm.public.ExamSkillGraph.create({
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph: { ...library.graph, skills: [budgets] },
      language: blueprint.language,
      model: "test",
      promptVersion: "test",
      runId: "test",
    });

    const { structure } = await prisma.orm.public.ExamBlueprint.where({
      id: blueprint.id,
    }).firstOrThrow();

    const subjects = noticeSubjects(examStructureSchema.parse(structure));

    await expect(
      applyNoticeGraph({
        blueprintId: blueprint.id,
        droppedSkillIds: [taxes.skillId, setup.id],
        goalId: goal.id,
        notice: { extraSkills: [], skills: [], subjects },
      }),
    ).resolves.toBe(true);

    const after = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    expect(parsePlanGraph(after.graph).skills.map((skill) => skill.skillId)).toStrictEqual([
      budgets.skillId,
      setup.id,
    ]);

    await expect(
      prisma.orm.public.PlanChange.where({ kind: "noticeChanged", planId: plan.id })
        .select("payload")
        .all(),
    ).resolves.toMatchObject([{ payload: { pathEffect: { topics: [taxes.name] } } }]);
  });

  it("repairs a plan from the shared graph as it stands: drops a removal, keeps one a later fix put back, adds its extra", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    const [budgets, taxes] = library.graph.skills;

    if (!budgets || !taxes) {
      throw new Error("The library needs two skills");
    }

    const strategy = await skillFixture({ name: "Pace an exam" });
    const extra = { ...budgets, area: "Exam strategy", name: strategy.name, skillId: strategy.id };

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation,
              name: "Finance",
              questions: 1,
              topics: ["Budget laws", "Taxes"],
              weight: 1,
            },
          ],
        },
      }),
    );

    await createGoalPath({
      goalId: goal.id,
      graph: {
        ...library.graph,
        skills: [
          { ...budgets, area: "Finance", topics: ["Budget laws"] },
          { ...taxes, area: "Finance", topics: ["Taxes"] },
        ],
      },
    });

    // The shared graph as a later fix left it, after the repair's workflow started.
    await prisma.orm.public.ExamSkillGraph.create({
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph: { ...library.graph, extraSkills: [extra], skills: [budgets] },
      language: blueprint.language,
      model: "test",
      promptVersion: "test",
      runId: "test",
    });

    // Budgets was removed by an older fix and put back by the later one, so it stays.
    await repairNoticePlan({
      blueprintId: blueprint.id,
      droppedSkillIds: [taxes.skillId, budgets.skillId],
      goalId: goal.id,
      movesExamDays: false,
    });

    const saved = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();
    const after = parsePlanGraph(saved.graph);

    expect(after.skills.map((skill) => skill.skillId)).toStrictEqual([budgets.skillId]);
    expect(after.extraSkills?.map((skill) => skill.skillId)).toStrictEqual([strategy.id]);
  });

  it("renames a plan's skill and its lessons' titles when a fix renames it in the shared graph", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    const [budgets, taxes] = library.graph.skills;

    if (!budgets || !taxes) {
      throw new Error("The library needs two skills");
    }

    const line = `budget laws, their stages and who votes each one ${crypto.randomUUID()}`;
    const unwritten = await skillFixture({ name: line });

    const placed = {
      ...budgets,
      area: "Finance",
      name: line,
      skillId: unwritten.id,
      topics: ["Budget laws"],
    };

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation,
              name: "Finance",
              questions: 1,
              topics: ["Budget laws", "Taxes"],
              weight: 1,
            },
          ],
        },
      }),
    );

    const taxesPlaced = { ...taxes, area: "Finance", topics: ["Taxes"] };

    await createGoalPath({
      goalId: goal.id,
      graph: { ...library.graph, skills: [placed, taxesPlaced] },
    });

    const name = "Follow a budget law through its stages";

    await prisma.orm.public.ExamSkillGraph.create({
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph: { ...library.graph, skills: [{ ...placed, name }, taxesPlaced] },
      language: blueprint.language,
      model: "test",
      promptVersion: "test",
      runId: "test",
    });

    await repairNoticePlan({ blueprintId: blueprint.id, goalId: goal.id, movesExamDays: false });

    const [saved, items] = await Promise.all([
      prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
      prisma.orm.public.PlanItem.where((row) =>
        and(
          row.plan.some((entry) => entry.goalId.eq(goal.id)),
          row.skillId.eq(unwritten.id),
          row.status.eq("todo"),
        ),
      ).all(),
    ]);

    expect(parsePlanGraph(saved.graph).skills[0]?.name).toBe(name);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.lessonId === null && item.titleSnapshot === name)).toBe(true);
  });

  it("adds a scored subject the notice gives no syllabus for from the shared graph", async () => {
    const { blueprint, goal, library } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    const [budgets] = library.graph.skills;

    if (!budgets) {
      throw new Error("The library needs a skill");
    }

    const reading = await skillFixture({ name: "Read short English texts" });

    const english = {
      ...budgets,
      area: "English",
      name: reading.name,
      skillId: reading.id,
      topics: [],
    };

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            { citation, name: "Finance", questions: 10, topics: ["Budget laws"], weight: null },
            { citation, name: "English", questions: 30, topics: [], weight: null },
          ],
        },
      }),
    );

    const finance = { ...budgets, area: "Finance", topics: ["Budget laws"] };

    await createGoalPath({ goalId: goal.id, graph: { ...library.graph, skills: [finance] } });

    await prisma.orm.public.ExamSkillGraph.create({
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph: { ...library.graph, skills: [finance, english] },
      language: blueprint.language,
      model: "test",
      promptVersion: "test",
      runId: "test",
    });

    await repairNoticePlan({ blueprintId: blueprint.id, goalId: goal.id, movesExamDays: false });

    const saved = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    expect(parsePlanGraph(saved.graph).skills.map((skill) => skill.skillId)).toStrictEqual([
      budgets.skillId,
      reading.id,
    ]);
  });

  it("asks once on a later repair when the notice's day never reached a plan, and not again after Keep mine", async () => {
    const { blueprint, goal } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-12-20",
      year: 2020,
    });

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [{ citation, name: "Finance", questions: 1, topics: ["Taxes"], weight: 1 }],
        },
      }),
    );

    const repair = () =>
      repairNoticePlan({ blueprintId: blueprint.id, goalId: goal.id, movesExamDays: false });

    await repair();
    await repair();

    const proposals = await findProposals(goal.id);

    expect(proposals.map((proposal) => proposal.payload)).toMatchObject([
      { operations: [{ kind: "setNoticeDate", targetDate: "2020-11-08" }], source: "notice" },
    ]);

    await decide({ changeId: proposals[0]?.id ?? "", goalId: goal.id, status: "declined" });
    await repair();

    await expect(findProposals(goal.id)).resolves.toStrictEqual([]);
    await expect(readTargetDate(goal.id)).resolves.toBe("2020-12-20");
  });

  it("lands a waiting legacy graph before replacing it with the exam-day question", async () => {
    const library = await planLibraryFixture({
      skills: [
        { area: "Finance", lessons: 1 },
        { area: "Logic", lessons: 1 },
      ],
    });

    const [finance, logic] = library.graph.skills;

    if (!finance || !logic) {
      throw new Error("Expected Finance and Logic");
    }

    const { blueprint, goal } = await plannedExam({
      days: ["2020-11-08"],
      graph: library.graph,
      targetDate: "2020-12-20",
      year: 2020,
    });

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [{ citation, name: "Finance", questions: 1, topics: ["Budgets"], weight: 1 }],
        },
      }),
    );

    const plan = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    const legacy = await planChangeFixture({
      kind: "edited",
      payload: {
        effect: {
          endDateAfter: "2020-10-04",
          endDateBefore: "2020-10-05",
          lessonsAdded: 0,
          lessonsRemoved: 1,
        },
        noticeGraph: { ...library.graph, skills: [{ ...finance, topics: ["Budgets"] }] },
        operations: [{ kind: "followNotice" }],
        source: NOTICE_SOURCE,
      },
      planId: plan.id,
      status: "proposed",
    });

    const screen = await readPlanScreen();

    expect(screen?.changes).toBeDefined();
    expect.soft(screen?.changes).not.toContainEqual(expect.objectContaining({ id: legacy.id }));

    await expect(
      prisma.orm.public.PlanChange.where({ id: legacy.id }).first(),
    ).resolves.toMatchObject({ status: "proposed" });

    await expect(proposeNoticeChange({ goalId: goal.id })).resolves.toBe("proposed");

    await expect(
      prisma.orm.public.PlanChange.where({ id: legacy.id }).first(),
    ).resolves.toMatchObject({ status: "replaced" });

    const updated = await prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow();

    expect(parsePlanGraph(updated.graph).skills).toMatchObject([
      { skillId: finance.skillId, topics: ["Budgets"] },
    ]);

    await expect(findProposals(goal.id)).resolves.toMatchObject([
      {
        payload: {
          operations: [{ estimated: false, kind: "setNoticeDate", targetDate: "2020-11-08" }],
        },
      },
    ]);
  });

  it("marks replacement of obsolete waiting notices once, with no planning-input bump", async () => {
    const { goal } = await plannedExam({
      days: ["2020-11-08"],
      targetDate: "2020-11-08",
      year: 2020,
    });

    const plan = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    const waiting = await planChangeFixture({
      payload: { operations: [], source: NOTICE_SOURCE },
      planId: plan.id,
      status: "proposed",
    });

    await Promise.all([
      proposeNoticeChange({ goalId: goal.id }),
      proposeNoticeChange({ goalId: goal.id }),
    ]);

    await expect(readInputVersion(plan.id)).resolves.toBe(plan.inputVersion);

    await expect(
      prisma.orm.public.PlanChange.where({ id: waiting.id }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "replaced" });
  });
});

async function readInputVersion(planId: string) {
  const plan = await prisma.orm.public.Plan.where({ id: planId }).firstOrThrow();
  return plan.inputVersion;
}
