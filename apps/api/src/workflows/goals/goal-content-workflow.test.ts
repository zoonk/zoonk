import { setTimeout } from "node:timers/promises";
import { put } from "@vercel/blob";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import {
  generateCourseOutline,
  streamCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { checkMemberCoverage } from "@zoonk/ai/tasks/curriculum/member-coverage";
import {
  generateSkillGraphFrame,
  generateSkillGraphSection,
  generateWholeSkillGraph,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type GeneratedItem, type ItemFormat } from "@zoonk/ai/tasks/items/item-schemas";
import { extractPastQuestions } from "@zoonk/ai/tasks/items/past-questions";
import {
  type PlacementItemsParams,
  generatePlacementItems,
} from "@zoonk/ai/tasks/items/placement-items";
import { solveItems } from "@zoonk/ai/tasks/items/solve-items";
import { classifyWorkField } from "@zoonk/ai/tasks/items/work-field";
import { type WrittenItemSet, writeItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { generateAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { fitPlanToRoutineFacts } from "@zoonk/ai/tasks/plans/plan-routine-fit";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { checkWarmUpCards } from "@zoonk/ai/tasks/warm-up/check-warm-up-cards";
import { toWarmUpCards } from "@zoonk/ai/tasks/warm-up/warm-up-cards";
import { generateWarmUpCards } from "@zoonk/ai/tasks/warm-up/write-warm-up-cards";
import { trackServerEvent } from "@zoonk/core/analytics/server";
import {
  claimWarmUp,
  failWarmUp,
  readWarmUpState,
} from "@zoonk/core/library/warm-ups/claim-warm-up";
import { loadPlanLessons } from "@zoonk/core/lookahead/speculative-lessons";
import { getNoticeWaitState } from "@zoonk/core/plans/notice-wait";
import { isPlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { type PlanView } from "@zoonk/core/plans/plan-view-contract";
import { prisma } from "@zoonk/db";
import { markPlanInputsChanged } from "@zoonk/db/learner-writes";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { courseBandsFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import * as logger from "@zoonk/utils/logger";
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { getWritable, sleep } from "workflow";
import { getRun, start } from "workflow/api";
import { z } from "zod";
import { loadPlacementPlan } from "../../../../../packages/core/src/learner/_utils/goal-skill-graph";
import { loadPlacementState } from "../../../../../packages/core/src/learner/placement/_utils/load-placement-state";
import { saveAnswerInputs } from "../../../../../packages/core/src/view-models/onboarding/_utils/save-onboarding-answer";
import { mockNoticeSubjectWriter } from "../_test-utils/notice-subject-writer";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { recordedOutput, replayStreamedOutline, taskResult } from "../_test-utils/recorded-outputs";
import { solveAsKeyed, solveLikeTheKeys } from "../_test-utils/solved-items";
import { getStartMock } from "../_test-utils/start-mock";
import { getWorkflowWriteMock } from "../_test-utils/workflow-mock";
import { courseDetailsWorkflow } from "../courses/course-details-workflow";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { backgroundTaskWorkflow } from "../follow-ups/background-task-workflow";
import { levelTestBankWorkflow } from "../language/level-test-bank-workflow";
import { skillLevelsWorkflow } from "../language/skill-levels-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { courseReleaseWorkflow } from "../products/course-release-workflow";
import { goalContentWorkflow } from "./goal-content-workflow";
import * as goalPlacement from "./goal-placement-items";
import { placementItemsWorkflow } from "./placement-items-workflow";
import * as lookaheadSteps from "./steps/goal-lookahead-steps";
import * as planSteps from "./steps/goal-plan-steps";
import * as warmUpSteps from "./steps/goal-warm-up-steps";
import * as noticeSteps from "./steps/notice-steps";

type SkillGraph = Awaited<ReturnType<typeof generateWholeSkillGraph>>["data"];
type CourseOutline = Awaited<ReturnType<typeof generateCourseOutline>>["data"];
type Specificity = Awaited<ReturnType<typeof classifyGoalSpecificity>>["data"];

function graphResult(graph: SkillGraph) {
  return { ...taskResult(graph), repaired: [] };
}

const recordedGraph = recordedOutput<SkillGraph>("skill-graph");

/**
 * Skills and courses are shared Library rows found by name, so names only this test uses keep it
 * from reusing what an earlier run left in the test database.
 */
function isolatedGraph(): SkillGraph {
  const token = crypto.randomUUID().slice(0, 8);

  return {
    ...recordedGraph,
    courses: recordedGraph.courses.map((course) => ({
      ...course,
      title: `${course.title} ${token}`,
    })),
    skills: recordedGraph.skills.map((skill) => ({ ...skill, name: `${skill.name} ${token}` })),
  };
}

/** A language graph learners aiming for any level share has situations in every band. */
function inEveryBand(graph: SkillGraph): SkillGraph {
  const bands = ["beginner", "intermediate", "advanced"] as const;

  return {
    ...graph,
    skills: graph.skills.map((skill, index) => ({
      ...skill,
      level: bands[index % bands.length] ?? skill.level,
    })),
  };
}

const outline = recordedOutput<CourseOutline>("course-outline");

const recordedOutline = {
  ...outline,
  chapters: outline.chapters.map((chapter) => ({
    ...chapter,
    lessons: chapter.lessons.slice(0, 2),
  })),
};

const planCoursesSchema = z.object({
  skills: z.array(z.object({ courseIds: z.array(z.string()), skillId: z.string() })),
});

const recordedSpecificity = recordedOutput<Specificity>("goal-specificity");
/** Past the five minutes a landing reading holds the reveal's wait. */
const LANDING_RAN_OUT_MS = 10 * 60 * 1000;

/** The workflow runtime's default `maxRetries`. */
const STEP_RETRIES = 3;

function skillLevelRuns() {
  return getStartMock().mock.calls.filter(([workflow]) => workflow === skillLevelsWorkflow);
}

function planSkillIdsOf(plan: { graph: unknown }): string[] {
  return planCoursesSchema.parse(plan.graph).skills.map((skill) => skill.skillId);
}

const RESEARCH_LIMIT_MS = 3000;

const placementItem = {
  context: null,
  difficulty: "easy" as const,
  fixedOrder: false,
  format: "multipleChoice" as const,
  image: null,
  options: [
    {
      isCorrect: true,
      misconception: null,
      reason: "Antibodies bind the antigen.",
      text: "Antibodies",
    },
    {
      isCorrect: false,
      misconception: "Thinks fever itself kills germs",
      reason: "Fever is a response, not a weapon that targets one germ.",
      text: "Fever",
    },
    {
      isCorrect: false,
      misconception: "Confuses a general response with recognition",
      reason: "Inflammation responds to many kinds of injury and infection.",
      text: "Inflammation",
    },
  ],
  question: "What part of the immune response recognizes one specific germ?",
  visual: null,
};

const warmUpCards = [
  {
    options: [
      { correct: true, text: "2" },
      { correct: false, text: "3" },
    ],
    question: "What is 1 + 1?",
    reveal: "Adding one to one gives two.",
  },
  {
    options: [
      { correct: true, text: "3" },
      { correct: false, text: "4" },
    ],
    question: "What is 2 + 1?",
    reveal: "Adding one to two gives three.",
  },
];

const tapPlacementItem = {
  difficulty: "medium" as const,
  format: "order" as const,
  question: "Put the steps of a vaccine's protection in order.",
  reason: "The body must meet the antigen before it can remember it.",
  steps: ["Vaccine given", "Antigen recognized", "Antibodies made", "Memory cells kept"],
};

const freeResponseItem = {
  context: "A researcher measures how fast yeast ferments sugar at five temperatures.",
  difficulty: "medium" as const,
  format: "essay" as const,
  keyPoints: ["Names temperature as the independent variable"],
  question: "(a) Identify the independent variable. (b) Explain why the rate drops above 40 °C.",
  rubric: [
    { criterion: "(a) Variable", description: "Identifies temperature", points: 1 },
    { criterion: "(b) Explanation", description: "Explains enzyme denaturation", points: 2 },
  ],
  sampleOutline: "(a) Temperature. (b) Enzymes denature, so fewer active sites.",
};

const ITEMS_BY_FORMAT: Partial<Record<ItemFormat, GeneratedItem>> = { essay: freeResponseItem };

function placementItemsFor({ format }: { format: ItemFormat }) {
  const items: GeneratedItem[] = [ITEMS_BY_FORMAT[format] ?? placementItem];
  return taskResult({ items });
}

const trueFalsePlacementItem = {
  context: null,
  difficulty: "medium" as const,
  format: "trueFalse" as const,
  image: null,
  isTrue: false,
  misconception: "Thinks a vaccine treats an infection it already has",
  reason: "A vaccine prepares the immune system before an infection; it doesn't cure one.",
  statement: "A vaccine cures an infection the person already has.",
  visual: null,
};

function placementBatchFor(params: PlacementItemsParams) {
  const quick = params.quickFormat === "trueFalse" ? trueFalsePlacementItem : placementItem;

  return taskResult({
    skills: params.skills.map((skill) => ({
      quick: Array.from({ length: skill.quickCount }, () => quick),
      taps: Array.from({ length: skill.tapCount }, (_, index) => ({
        ...tapPlacementItem,
        question: `${tapPlacementItem.question} (${index + 1})`,
      })),
    })),
  });
}

async function newGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { answered: [], level: "basic", purpose: "overview" },
    planRevealedAt: null,
    prompt: "Understand how vaccines train the immune system",
    title: "How vaccines work",
    userId: user.id,
    ...attrs,
  });

  await prisma.plan.create({
    data: { goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } },
  });

  return { goal, user };
}

/** Tests share database rows, so each test's learners type words no other test's learners type. */
function italianAnswers() {
  return {
    details: { answered: ["reason", "level"], level: "basic" },
    kind: "language" as const,
    language: "pt",
    prompt: `Quero ficar fluente em italiano ${crypto.randomUUID().slice(0, 8)}`,
    targetLanguage: "it",
  };
}

async function runPlacementInline(workflow: unknown, args: unknown[]) {
  if (workflow === placementItemsWorkflow) {
    await placementItemsWorkflow(...(args as Parameters<typeof placementItemsWorkflow>));
  }

  return { runId: "started-run" } as Awaited<ReturnType<typeof start>>;
}

async function withCommittedPlanBeforePlacement<T>(run: () => Promise<T>): Promise<T> {
  const committed = new Set<string>();
  const createPlan = planSteps.createGoalPlanStep;
  const preparePlacement = goalPlacement.preparePlanPlacement;

  const creation = vi.spyOn(planSteps, "createGoalPlanStep").mockImplementation(async (input) => {
    const tasks = await createPlan(input);
    committed.add(input.goalId);
    return tasks;
  });

  const placement = vi
    .spyOn(goalPlacement, "preparePlanPlacement")
    .mockImplementation(async (input) => {
      expect(
        committed.has(input.goalId),
        "A goal's initial plan commits before its placement writer starts",
      ).toBe(true);

      return preparePlacement(input);
    });

  try {
    const result = await run();
    expect(placement).toHaveBeenCalledOnce();
    return result;
  } finally {
    creation.mockRestore();
    placement.mockRestore();
  }
}

function isGoalReady(goalId: string): boolean {
  return getStreamedEvents().some(
    (event) =>
      event.entityId === goalId && event.step === "goalReady" && event.status === "completed",
  );
}

/** Placement marking the plan's first `lessons` known moves its start, as the learner's answers would. */
async function testOutPlanStart({
  goalId,
  lessons,
  userId,
}: {
  goalId: string;
  lessons: number;
  userId: string;
}) {
  const opening = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    take: lessons,
    where: { kind: "lesson", plan: { goalId }, status: "todo" },
  });

  await prisma.$transaction(async (tx) => {
    await markPlanInputsChanged(tx, { userIds: [userId] });

    await tx.planItem.updateMany({
      data: { completedAt: new Date(), status: "testedOut" },
      where: {
        kind: "lesson",
        plan: { goalId },
        skillId: { in: opening.flatMap((item) => item.skillId ?? []) },
        status: "todo",
      },
    });
  });
}

/** The plan's start is followed with more sleeps once the first lesson is on its way. */
function countSleepsBeforeFirstLesson(): number {
  const calls = getStartMock().mock.calls;
  const lessonCall = calls.findIndex(([workflow]) => workflow === lessonContentWorkflow);
  const lessonOrder = getStartMock().mock.invocationCallOrder[lessonCall] ?? Infinity;

  return vi.mocked(sleep).mock.invocationCallOrder.filter((order) => order < lessonOrder).length;
}

function runOutlinesInline() {
  getStartMock().mockImplementation(async (workflow, args) => {
    if (workflow === courseOutlineWorkflow) {
      await courseOutlineWorkflow(...(args as Parameters<typeof courseOutlineWorkflow>));
    }

    return runPlacementInline(workflow, args);
  });
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Noon (UTC) on the next `weekday`, near the database's own clock. */
function comingWeekday(weekday: number): Date {
  const now = new Date();
  const days = (weekday - now.getUTCDay() + WEEKDAYS.length) % WEEKDAYS.length;

  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, 12));
}

const citation = { passage: "", sourceId: "notice" };

function examStructure(topics: string[]) {
  return {
    formats: [{ citation, description: "Multiple choice", kind: "multipleChoice", options: null }],
    mock: null,
    rules: [],
    subjects: [{ citation, name: "Immunology", questions: null, topics, weight: 1 }],
  };
}

function researchEndsWhenAsked(work: () => Promise<void>) {
  const ended: { current: Promise<void> | null } = { current: null };

  vi.mocked(getRun).mockImplementation(() => {
    ended.current ??= work();

    return {
      exists: Promise.resolve(true),
      status: ended.current.then(() => "completed"),
    } as never;
  });
}

function inDays(days: number): string {
  return new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, 10);
}

function examDayEdition(date: string) {
  return {
    check: null,
    citations: [],
    dates: [{ citation, date, kind: "exam", label: "Exam day", startTime: null }],
    noticeUrl: null,
    questionCount: null,
    sourceHash: null,
    timeZone: null,
    year: Number(date.slice(0, 4)),
  };
}

const planWeightsSchema = z.object({
  skills: z.array(z.object({ skillId: z.string(), weight: z.number().nullable() })),
});

function withTopic({ graph, topic }: { graph: SkillGraph; topic: string }): SkillGraph {
  return {
    ...graph,
    skills: graph.skills.map((skill, index) =>
      index === 0 ? { ...skill, area: "Immunology", topics: [topic] } : skill,
    ),
  };
}

const planPlacesSchema = z.object({
  skills: z.array(
    z.object({ area: z.string().nullable(), topics: z.array(z.string()).optional() }),
  ),
});

function setChoice(question: string, evidence: string, [right, ...wrong]: string[]) {
  return {
    difficulty: "medium" as const,
    evidence,
    fixedOrder: false,
    format: "multipleChoice" as const,
    options: [
      {
        isCorrect: true,
        misconception: null,
        reason: `The passage says that ${evidence}.`,
        text: right ?? "",
      },
      ...wrong.map((text) => ({
        isCorrect: false,
        misconception: "Misreads the passage",
        reason: `The passage says that ${evidence}.`,
        text,
      })),
    ],
    question: `${question} ${crypto.randomUUID()}`,
    skill: 1,
  };
}

/** Members 1 and 3 are the graph's first two skills; member 2 has none. */
function listMissingSecond() {
  vi.mocked(checkMemberCoverage).mockResolvedValue(
    taskResult(
      {
        members: [
          { name: "First", number: 1, skills: ["identify-pathogens"] },
          { name: "Second", number: 2, skills: [] },
          { name: "Third", number: 3, skills: ["recognize-antigens"] },
        ],
        reason: "Your plan left out the second.",
        set: "Immune steps",
        uncovered: [
          {
            description: "Explain the second step.",
            member: "Second",
            name: `Explain the second step ${crypto.randomUUID().slice(0, 8)}`,
            number: 2,
          },
        ],
      },
      "anthropic/claude-haiku-5.5",
    ),
  );
}

describe(goalContentWorkflow, () => {
  beforeAll(async () => {
    await aiOrganizationFixture();
  });

  let graph: SkillGraph;

  beforeEach(() => {
    graph = isolatedGraph();
    vi.mocked(generateWarmUpCards).mockResolvedValue(taskResult({ cards: [] }));

    vi.mocked(checkWarmUpCards).mockImplementation(async ({ cards }) =>
      taskResult(
        { verdicts: cards.map(({ id }) => ({ id, keep: true, problem: null })) },
        "anthropic/claude-haiku-5.5",
      ),
    );

    getStartMock().mockImplementation(runPlacementInline);

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult(recordedSpecificity, "openai/gpt-6-luna"),
    );

    const { data: frame, ...frameResult } = taskResult({ courses: [], phases: [], sections: [] });
    vi.mocked(generateSkillGraphFrame).mockResolvedValue({ ...frameResult, output: frame });

    vi.mocked(generateWholeSkillGraph).mockImplementation(async (params) =>
      graphResult(params.goalKind === "language" ? inEveryBand(graph) : graph),
    );

    vi.mocked(generateCourseOutline).mockResolvedValue(taskResult(recordedOutline));

    vi.mocked(streamCourseOutline).mockImplementation(
      replayStreamedOutline(recordedOutline) as never,
    );

    vi.mocked(generateItems).mockImplementation(async (params) => placementItemsFor(params));

    vi.mocked(generatePlacementItems).mockImplementation(async (params) =>
      placementBatchFor(params),
    );

    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
        }) as never,
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({ examWeights: [], missing: [], placements: [] }, "google/gemini-3.8-flash"),
    );
  });

  it("prepares placement and first lessons on retry after the graph saved but its run crashed", async () => {
    const { goal } = await newGoal({
      details: { answered: ["purpose"], onboardingId: crypto.randomUUID(), purpose: "overview" },
      planRevealedAt: null,
    });

    await saveAnswerInputs({ goal, input: { level: "basic", question: "level" } });

    const owed = await prisma.followUp.findMany({
      where: { kind: "preparePlacementItems", userId: goal.userId },
    });

    if (owed.length > 0) {
      await placementItemsWorkflow({ goalId: goal.id });
    }

    const write = getWorkflowWriteMock();

    write.mockImplementation(async (chunk) => {
      if (
        typeof chunk === "string" &&
        chunk.includes('"step":"createPlan"') &&
        chunk.includes('"status":"completed"')
      ) {
        throw new Error("The run crashed after saving its graph");
      }
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).rejects.toThrow(
      "The run crashed after saving its graph",
    );

    const plan = await loadPlacementPlan(goal.id);

    await expect(
      loadPlacementState({ goalId: goal.id, plan, userId: goal.userId }),
    ).resolves.toMatchObject({ next: null, status: "unavailable" });

    write.mockReset().mockResolvedValue(null);
    getStartMock().mockClear();

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "prepared",
    });

    expect(getStartMock()).toHaveBeenCalledWith(
      placementItemsWorkflow,
      [expect.objectContaining({ goalId: goal.id })],
      expect.any(Object),
    );

    expect(getStreamedEvents()).toContainEqual(
      expect.objectContaining({ status: "started", step: "prepareFirstLessons" }),
    );

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ placementPreparedAt: expect.any(Date) });
  });

  it.each([false, true])(
    "prepares the rebuilt graph's placement only if it is still ahead (taken: %s)",
    async (taken) => {
      const { goal } = await newGoal({
        details: {
          answered: ["purpose", "level", ...(taken ? ["placement"] : [])],
          level: "basic",
          purpose: "overview",
        },
        planRevealedAt: null,
      });

      await goalContentWorkflow({ goalId: goal.id });
      getStartMock().mockClear();
      vi.mocked(generateWholeSkillGraph).mockResolvedValue(graphResult(isolatedGraph()));

      await goalContentWorkflow({ goalId: goal.id, rebuild: true });

      const placementRuns = getStartMock().mock.calls.filter(
        ([workflow]) => workflow === placementItemsWorkflow,
      );

      expect(placementRuns).toHaveLength(taken ? 0 : 1);

      expect(vi.mocked(generateWholeSkillGraph).mock.calls.at(-1)?.[0].serviceTier).toBe(
        "priority",
      );

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      ).resolves.toMatchObject({ placementPreparedAt: expect.any(Date) });
    },
  );

  it.each(["ready", "failed"] as const)(
    "publishes goalReady while a warm-up is still pending, then drains its %s outcome before closing",
    async (outcome) => {
      const { goal } = await newGoal();

      const subjectKey = crypto.randomUUID();

      vi.mocked(classifyGoalSpecificity).mockResolvedValue(
        taskResult({ ...recordedSpecificity, generalGoal: `Arithmetic ${subjectKey}` }),
      );

      const pending = Promise.withResolvers<Awaited<ReturnType<typeof generateWarmUpCards>>>();
      vi.mocked(generateWarmUpCards).mockReturnValue(pending.promise);
      const close = vi.fn(async () => {});

      vi.mocked(getWritable).mockReturnValue({
        getWriter: () => ({ close, releaseLock: vi.fn(), write: getWorkflowWriteMock() }),
      } as never);

      const run = goalContentWorkflow({ goalId: goal.id });

      try {
        await vi.waitFor(
          () => {
            expect(isGoalReady(goal.id)).toBe(true);
            expect(close).not.toHaveBeenCalled();
            expect(generateWarmUpCards).toHaveBeenCalledOnce();
          },
          { timeout: 15_000 },
        );
      } finally {
        if (outcome === "failed") {
          pending.reject(new Error("Writer unavailable after retries"));
        } else {
          pending.resolve(taskResult({ cards: warmUpCards }));
        }

        await run;
      }

      const stored = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

      const events = getStreamedEvents().filter(
        ({ step }) => step === "warmUpReady" || step === "warmUpFailed",
      );

      expect(close).toHaveBeenCalledOnce();

      await expect(readWarmUpState(stored.warmUpId)).resolves.toStrictEqual(
        outcome === "ready" ? { id: stored.warmUpId, status: "ready" } : null,
      );

      expect(events).toStrictEqual(
        outcome === "ready"
          ? [
              {
                entityId: goal.id,
                status: "completed",
                step: "warmUpReady",
                warmUpId: stored.warmUpId,
              },
            ]
          : [{ entityId: goal.id, status: "completed", step: "warmUpFailed" }],
      );

      expect(
        vi.mocked(checkWarmUpCards).mock.calls.map(([params]) => params.writerModel),
      ).toStrictEqual(outcome === "ready" ? ["openai/gpt-6-sol"] : []);

      await expect(
        prisma.warmUp.findFirst({ where: { identityKey: { endsWith: subjectKey } } }),
      ).resolves.toMatchObject({ status: outcome });

      expect(getStreamedEvents().some(({ step }) => step === "workflowError")).toBe(false);
    },
  );

  it("closes the ready stream while plan follow-up work is still pending", async () => {
    const { goal } = await newGoal();

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: `Arithmetic ${crypto.randomUUID()}` }),
    );

    const follow = Promise.withResolvers<boolean>();
    const following = vi.fn();

    vi.mocked(sleep).mockImplementation(async (duration) => {
      if (String(duration) === "5s" && isGoalReady(goal.id)) {
        following();
        await follow.promise;
      }
    });

    const close = vi.fn(async () => {});

    vi.mocked(getWritable).mockReturnValue({
      getWriter: () => ({ close, releaseLock: vi.fn(), write: getWorkflowWriteMock() }),
    } as never);

    const run = goalContentWorkflow({ goalId: goal.id });

    try {
      await vi.waitFor(
        () => {
          expect(isGoalReady(goal.id)).toBe(true);
          expect(following).toHaveBeenCalledWith();
          expect(close).toHaveBeenCalledOnce();
        },
        { timeout: 15_000 },
      );
    } finally {
      follow.resolve(true);
      await run;
    }

    expect(close).toHaveBeenCalledOnce();
  });

  it("reuses a ready warm-up and reports its id without writing again", async () => {
    const [{ goal: first }, { goal: second }] = await Promise.all([newGoal(), newGoal()]);

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: `Arithmetic ${crypto.randomUUID()}` }),
    );

    vi.mocked(generateWarmUpCards).mockResolvedValue(taskResult({ cards: warmUpCards }));
    await goalContentWorkflow({ goalId: first.id });
    await goalContentWorkflow({ goalId: second.id });
    const stored = await prisma.goal.findUniqueOrThrow({ where: { id: first.id } });
    expect(stored.warmUpId).toBeTruthy();
    expect(generateWarmUpCards).toHaveBeenCalledOnce();
    expect(checkWarmUpCards).toHaveBeenCalledOnce();

    expect(getStreamedEvents().filter(({ step }) => step === "warmUpReady")).toStrictEqual([
      { entityId: first.id, status: "completed", step: "warmUpReady", warmUpId: stored.warmUpId },
      { entityId: second.id, status: "completed", step: "warmUpReady", warmUpId: stored.warmUpId },
    ]);
  });

  it("follows another run's deck and links only when it becomes ready", async () => {
    const [{ goal }, { goal: owner }] = await Promise.all([newGoal(), newGoal()]);
    const generalGoal = `Arithmetic ${crypto.randomUUID()}`;
    const scope = { generalGoal, language: "en", ownerId: null, targetLanguage: null };

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal }),
    );

    const claim = await claimWarmUp({ goalId: owner.id, scope, workflowRunId: "other-writer" });

    if (claim.status !== "claimed") {
      throw new Error("Expected another run to claim this deck");
    }

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      warmUpId: null,
    });

    vi.mocked(sleep).mockImplementation(async (duration) => {
      if (String(duration) === "2s") {
        await prisma.warmUp.update({
          data: { cards: toWarmUpCards(warmUpCards), status: "ready" },
          where: { id: claim.id },
        });
      }
    });

    await goalContentWorkflow({ goalId: goal.id });
    expect(generateWarmUpCards).not.toHaveBeenCalled();
    expect(checkWarmUpCards).not.toHaveBeenCalled();

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      warmUpId: claim.id,
    });

    expect(getStreamedEvents().filter(({ step }) => step === "warmUpReady")).toStrictEqual([
      { entityId: goal.id, status: "completed", step: "warmUpReady", warmUpId: claim.id },
    ]);
  });

  it("stops following after its bounded wait without failing the plan or taking the writer's claim", async () => {
    const [{ goal }, { goal: owner }] = await Promise.all([newGoal(), newGoal()]);
    const generalGoal = `Arithmetic ${crypto.randomUUID()}`;
    const scope = { generalGoal, language: "en", ownerId: null, targetLanguage: null };

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal }),
    );

    const claim = await claimWarmUp({ goalId: owner.id, scope, workflowRunId: "other-writer" });

    if (claim.status !== "claimed") {
      throw new Error("Expected another run to claim this deck");
    }

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    expect(
      vi.mocked(sleep).mock.calls.filter(([duration]) => String(duration) === "2s"),
    ).toHaveLength(29);

    expect(generateWarmUpCards).not.toHaveBeenCalled();

    expect(
      getStreamedEvents().filter(({ step }) => step === "warmUpReady" || step === "warmUpFailed"),
    ).toStrictEqual([{ entityId: goal.id, status: "completed", step: "warmUpFailed" }]);

    const followed = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    await expect(readWarmUpState(followed.warmUpId)).resolves.toStrictEqual({
      id: claim.id,
      status: "writing",
    });

    await expect(
      prisma.warmUp.findUniqueOrThrow({ where: { id: claim.id } }),
    ).resolves.toMatchObject({ runId: "other-writer", status: "writing" });
  });

  it.each(["the writer failed before this run claimed", "reading its status kept failing"])(
    "tells a goal's wait no deck is coming when %s",
    async (end) => {
      const [{ goal }, { goal: owner }] = await Promise.all([newGoal(), newGoal()]);
      const generalGoal = `Arithmetic ${crypto.randomUUID()}`;
      const scope = { generalGoal, language: "en", ownerId: null, targetLanguage: null };

      vi.mocked(classifyGoalSpecificity).mockResolvedValue(
        taskResult({ ...recordedSpecificity, generalGoal }),
      );

      const claim = await claimWarmUp({ goalId: owner.id, scope, workflowRunId: "other-writer" });

      if (claim.status !== "claimed") {
        throw new Error("Expected another run to claim this deck");
      }

      // An earlier attempt of this goal's run linked the deck, so its wait shows the quiz coming.
      await claimWarmUp({ goalId: goal.id, scope, workflowRunId: "earlier-attempt" });

      if (end === "the writer failed before this run claimed") {
        await failWarmUp({ id: claim.id, workflowRunId: "other-writer" });
      }

      const statusRead = vi
        .spyOn(warmUpSteps, "readWarmUpStatusStep")
        .mockRejectedValue(new Error("Status read failed after retries"));

      try {
        await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
          status: "built",
        });
      } finally {
        statusRead.mockRestore();
      }

      expect(
        getStreamedEvents().filter(({ step }) => step === "warmUpReady" || step === "warmUpFailed"),
      ).toStrictEqual([{ entityId: goal.id, status: "completed", step: "warmUpFailed" }]);
    },
  );

  it("builds the skill graph, the plan and the main course, and starts the outlines and placement questions", async () => {
    const { goal } = await newGoal();

    const result = await goalContentWorkflow({ goalId: goal.id, platform: "web" });

    expect(result).toStrictEqual({ goalId: goal.id, speculativeLessonIds: [], status: "built" });

    const [stored, plan, items, questions] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ include: { primaryCourse: true }, where: { id: goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.planItem.findMany({ where: { kind: "lesson", plan: { goalId: goal.id } } }),
      prisma.item.count({
        where: { skill: { planItems: { some: { plan: { goalId: goal.id } } } } },
      }),
    ]);

    expect(stored.primaryCourse).toMatchObject({
      title: graph.courses[0]?.title,
      visibility: "public",
    });

    expect(stored.generationRunId).toStrictEqual(expect.any(String));

    expect(plan.phases).toHaveLength(graph.phases.length);

    const { skills } = planCoursesSchema.parse(plan.graph);

    expect(skills.map((skill) => skill.courseIds)).toStrictEqual(
      skills.map(() => [stored.primaryCourseId]),
    );

    expect(items).toHaveLength(graph.skills.length);
    expect(items.every((item) => item.skillId !== null && item.lessonId === null)).toBe(true);
    expect(questions).toBeGreaterThan(0);

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({
        analytics: { distinctId: goal.userId, goalId: goal.id, platform: "web" },
        courseId: stored.primaryCourseId,
        waitedSkillId: items.toSorted((a, b) => a.position - b.position)[0]?.skillId,
      }),
    ]);

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: goal.userId,
        name: "Plan Created",
        shared: expect.objectContaining({ platform: "web" }),
      }),
    );

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].serviceTier).toBe("priority");
    const placementCalls = vi.mocked(generatePlacementItems).mock.calls.map(([params]) => params);

    expect(placementCalls.length).toBeGreaterThan(0);

    const priority = new Set(
      placementCalls
        .filter((call) => call.serviceTier === "priority")
        .flatMap((call) => call.skills.map((skill) => skill.name)),
    );

    const written = new Set(
      placementCalls.flatMap((call) => call.skills.map((skill) => skill.name)),
    );

    expect(priority.size).toBeGreaterThanOrEqual(Math.min(8, written.size));

    expect(
      placementCalls.every(
        (call) =>
          call.serviceTier !== "flex" &&
          call.skills.length <= 2 &&
          call.skills.every((skill) => skill.quickCount === 0 && skill.tapCount === 3),
      ),
    ).toBe(true);

    await expect(
      prisma.item.count({
        where: { format: "typed", skill: { planItems: { some: { plan: { goalId: goal.id } } } } },
      }),
    ).resolves.toBe(0);

    const events = getStreamedEvents().map(
      (event) => `${String(event.step)}:${String(event.status)}`,
    );

    // The deck step runs beside the plan, so its one event lands anywhere after the scope is decided.
    expect(events.filter((event) => event.startsWith("warmUp"))).toStrictEqual([
      "warmUpFailed:completed",
    ]);

    expect(
      events.filter(
        (event) => !event.startsWith("preparePlacement") && !event.startsWith("warmUp"),
      ),
    ).toStrictEqual([
      "understandGoal:started",
      "buildSkillGraph:started",
      "buildSkillGraph:completed",
      "saveSkills:started",
      "createPlan:completed",
      "outlineCourses:started",
      "prepareFirstLessons:started",
      "goalReady:completed",
    ]);

    expect(events.indexOf("preparePlacement:started")).toBeGreaterThan(
      events.indexOf("createPlan:completed"),
    );

    expect(start).toHaveBeenCalledWith(
      placementItemsWorkflow,
      [expect.objectContaining({ goalId: goal.id })],
      { experimental_hook: { token: `placement-items:${goal.id}` } },
    );

    expect(plan.placementPreparedAt).toBeInstanceOf(Date);
    expect(plan.buildFailedAt).toBeNull();
  });

  describe("a goal that names a complete list", () => {
    const planNamesSchema = z.object({ skills: z.array(z.object({ name: z.string() })) });

    async function loadPlanNames(goalId: string) {
      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
      return { names: planNamesSchema.parse(plan.graph).skills.map((skill) => skill.name), plan };
    }

    it("adds the member its graph leaves out between its neighbors and marks the plan checked", async () => {
      const { goal } = await newGoal();
      listMissingSecond();

      await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
        status: "built",
      });

      expect(checkCoverage).not.toHaveBeenCalled();

      expect(checkMemberCoverage).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          serviceTier: "priority",
          skills: graph.skills.map(({ key, name }) => ({ key, name })),
        }),
      );

      const { names, plan } = await loadPlanNames(goal.id);
      const [first, third] = graph.skills.map((skill) => skill.name);
      const at = names.findIndex((name) => name.startsWith("Explain the second step"));

      expect(names).toHaveLength(graph.skills.length + 1);
      expect(names.slice(at - 1, at + 2)).toStrictEqual([first, names[at], third]);
      expect(plan.membersCheckedAt).toBeInstanceOf(Date);
    });

    it("checks the members after the reference check, on the graph it covered", async () => {
      const { goal, user } = await newGoal();
      const syllabus = await sourceFixture({ extractedText: "1. Antigens", title: "Syllabus" });

      await learnerSourceFixture({
        goalId: goal.id,
        origin: "research",
        sourceId: syllabus.id,
        userId: user.id,
      });

      const added = `Explain how adjuvants help ${crypto.randomUUID().slice(0, 8)}`;

      vi.mocked(checkCoverage).mockResolvedValue(
        taskResult({
          examWeights: [],
          missing: [
            {
              area: null,
              description: "Adjuvants.",
              estimatedLessons: 2,
              examWeight: null,
              name: added,
              prerequisites: [],
              reference: "Syllabus",
              syllabusLine: "1. Antigens",
              topics: [],
            },
          ],
          placements: [],
        }),
      );

      await goalContentWorkflow({ goalId: goal.id });

      const [coverage] = vi.mocked(checkCoverage).mock.invocationCallOrder;
      const [members] = vi.mocked(checkMemberCoverage).mock.invocationCallOrder;

      expect(coverage).toBeLessThan(members ?? 0);

      expect(vi.mocked(checkMemberCoverage).mock.calls[0]?.[0].skills).toContainEqual(
        expect.objectContaining({ name: added }),
      );
    });

    it("keeps the learner's plan when the check fails, leaving the check owed", async () => {
      const { goal } = await newGoal();
      vi.mocked(checkMemberCoverage).mockRejectedValue(new Error("Provider unavailable"));

      await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
        status: "built",
      });

      const { names, plan } = await loadPlanNames(goal.id);

      expect(names).toHaveLength(graph.skills.length);
      expect(plan.membersCheckedAt).toBeNull();
    });

    it("owes no check for a goal built from the learner's own material", async () => {
      const { goal, user } = await newGoal();
      const notes = await sourceFixture({ extractedText: "Slide 1: Antigens", title: "Slides" });
      await learnerSourceFixture({ goalId: goal.id, sourceId: notes.id, userId: user.id });

      await goalContentWorkflow({ goalId: goal.id });

      expect(checkMemberCoverage).not.toHaveBeenCalled();

      await expect(loadPlanNames(goal.id)).resolves.toMatchObject({
        plan: { membersCheckedAt: expect.any(Date) },
      });
    });
  });

  it("starts placement's questions from all saved skills after committing the initial plan", async () => {
    const { goal } = await newGoal();
    const names = graph.skills.map((skill) => skill.name);
    const countSkills = () => prisma.skill.count({ where: { name: { in: names } } });
    const atCalls: number[] = [];

    vi.mocked(generatePlacementItems).mockImplementation(async (params) => {
      atCalls.push(await countSkills());
      return placementBatchFor(params);
    });

    await goalContentWorkflow({ goalId: goal.id });

    const saved = await countSkills();

    expect(saved).toBeGreaterThan(0);
    expect(atCalls.length).toBeGreaterThan(0);
    expect(atCalls).toStrictEqual(atCalls.map(() => saved));
  });

  it("reports a curriculum it couldn't build as a failed generation for the learner who asked", async () => {
    const { goal } = await newGoal();
    vi.mocked(generateWholeSkillGraph).mockRejectedValue(new Error("Provider unavailable"));

    await expect(goalContentWorkflow({ goalId: goal.id, platform: "ios" })).rejects.toThrow(
      "Provider unavailable",
    );

    expect(getStreamedEvents().at(-1)).toMatchObject({
      reason: "aiGenerationFailed",
      status: "error",
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });

    const curriculumFailures = vi
      .mocked(trackServerEvent)
      .mock.calls.filter(([event]) =>
        Object.values(event.properties ?? {}).includes("goal-content"),
      );

    expect(curriculumFailures).toStrictEqual([
      [
        expect.objectContaining({
          distinctId: goal.userId,
          name: "Generation Failed",
          properties: { content_kind: "curriculum", model: null, task: "goal-content" },
          shared: expect.objectContaining({ platform: "ios" }),
        }),
      ],
    ]);
  });

  it("reports a course plan's failed preparation for the learner who asked", async () => {
    const course = await courseFixture({ isPublished: true, visibility: "public" });

    const { goal } = await newGoal({
      details: { courseStart: { chapterId: null } },
      primaryCourseId: course.id,
    });

    // The workflow runtime exposes an exhausted step as a rejection.
    const preparation = vi
      .spyOn(planSteps, "prepareCourseGoalPlanStep")
      .mockRejectedValueOnce(new Error("Course plan unavailable"));

    try {
      await expect(goalContentWorkflow({ goalId: goal.id, platform: "ios" })).rejects.toThrow(
        "Course plan unavailable",
      );

      expect(getStreamedEvents().at(-1)).toMatchObject({
        reason: "aiGenerationFailed",
        status: "error",
      });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });

      expect(trackServerEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          distinctId: goal.userId,
          name: "Generation Failed",
          shared: expect.objectContaining({ platform: "ios" }),
        }),
      );
    } finally {
      preparation.mockRestore();
    }
  });

  it("makes the goal ready even when the questions written ahead for placement fail", async () => {
    const { goal } = await newGoal();
    vi.mocked(generatePlacementItems).mockRejectedValue(new Error("Provider unavailable"));

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      goalId: goal.id,
      speculativeLessonIds: [],
      status: "built",
    });

    expect(generatePlacementItems).toHaveBeenCalledWith(
      expect.objectContaining({ quickFormat: "multipleChoice" }),
    );

    expect(getStreamedEvents().at(-1)).toMatchObject({ status: "completed", step: "goalReady" });

    await expect(
      prisma.planItem.count({ where: { kind: "lesson", plan: { goalId: goal.id } } }),
    ).resolves.toBe(graph.skills.length);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ buildFailedAt: null, placementPreparedAt: expect.any(Date) });

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Generation Failed",
        properties: { content_kind: "curriculum", model: null, task: "placement-questions" },
      }),
    );
  });

  it("clears a failed build when the learner starts the goal again", async () => {
    const { goal } = await newGoal();
    vi.mocked(generateWholeSkillGraph).mockRejectedValueOnce(new Error("Provider unavailable"));

    await expect(goalContentWorkflow({ goalId: goal.id })).rejects.toThrow();

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ buildFailedAt: null, placementPreparedAt: expect.any(Date) });
  });

  it("builds a shared graph from the goal's general form, never the learner's own words", async () => {
    const { goal } = await newGoal({
      details: {
        level: "none",
        purpose: "careerChange",
        reason: "Cansei de dar aula na escola Santa Rita",
        role: "Professora em Pelotas",
      },
      prompt: "Sou a Joana, professora em Pelotas, e quero entender como vacinas funcionam",
    });

    await goalContentWorkflow({ goalId: goal.id, platform: "web" });

    const [params] = vi.mocked(generateWholeSkillGraph).mock.calls[0] ?? [];

    expect(params?.goal).toBe(recordedSpecificity.generalGoal ?? goal.title);
    expect(JSON.stringify(params)).not.toMatch(/Joana|Pelotas|Santa Rita|Professora/u);
  });

  it("sets a new plan up in steps of its own, and finishes a task that kept failing on the goal's next run", async () => {
    const { goal, user } = await newGoal();

    await Promise.all([
      learningProfileFixture({ memoryEnabled: true, userId: user.id }),
      memoryFactFixture({
        category: "routine",
        statement: "Never studies on Sundays",
        userId: user.id,
      }),
    ]);

    const overloaded = new Error("The provider is overloaded");
    vi.mocked(fitPlanToRoutineFacts).mockRejectedValue(overloaded);

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    const setupOf = async () => {
      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
      return plan.setupTasks;
    };

    await expect(setupOf()).resolves.toStrictEqual(["routine"]);

    vi.mocked(fitPlanToRoutineFacts).mockResolvedValue(
      taskResult({
        operations: [{ kind: "setWeekdayMinutes", minutes: 0, weekdays: [0] }],
        reason: "Sundays are off, since you never study then.",
      }),
    );

    await goalContentWorkflow({ goalId: goal.id });

    await expect(setupOf()).resolves.toStrictEqual([]);

    await expect(
      prisma.planChange.findMany({ where: { plan: { goalId: goal.id }, status: "applied" } }),
    ).resolves.toMatchObject([{ reason: "Sundays are off, since you never study then." }]);
  });

  it("reports a goal that no longer exists without building anything", async () => {
    const goalId = crypto.randomUUID();

    await expect(goalContentWorkflow({ goalId })).resolves.toStrictEqual({
      goalId,
      speculativeLessonIds: [],
      status: "missing",
    });

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    expect(getStreamedEvents().at(-1)).toMatchObject({ reason: "notFound", status: "error" });
  });

  it("starts the first lessons of the likely starting phases once the first outline lands", async () => {
    const { goal, user } = await newGoal();
    runOutlinesInline();

    const result = await goalContentWorkflow({ goalId: goal.id });

    expect(result.speculativeLessonIds).toHaveLength(2);

    const analytics = { distinctId: user.id, goalId: goal.id };

    for (const [index, lessonId] of result.speculativeLessonIds.entries()) {
      expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
        {
          analytics,
          forExam: false,
          lessonId,
          planGoalId: goal.id,
          planManifest: expect.objectContaining({
            goalId: goal.id,
            targets: expect.arrayContaining([expect.objectContaining({ lessonId })]),
          }),
          wait: index === 0 ? "learner" : "soon",
        },
      ]);
    }

    const { goal: plusGoal, user: plus } = await newGoal();

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: plus.id, status: "active" },
    });

    await expect(goalContentWorkflow({ goalId: plusGoal.id })).resolves.toMatchObject({
      speculativeLessonIds: expect.toSatisfy((ids: string[]) => ids.length === 4),
    });
  });

  it("outlines only the courses a Plus subscriber's plan reaches within two weeks, like anyone's", async () => {
    const [phase] = graph.phases;
    const [course] = graph.courses;

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({
        ...graph,
        courses: course ? [course, { ...course, key: "later", title: `${course.title} 2` }] : [],
        phases: phase ? [phase, { ...phase, title: `${phase.title} 2` }] : [],
        skills: graph.skills.map((skill, index) =>
          index < 12
            ? { ...skill, estimatedLessons: 12 }
            : { ...skill, course: "later", phase: 2, prerequisites: [] },
        ),
      }),
    );

    const { goal, user } = await newGoal();

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    await goalContentWorkflow({ goalId: goal.id });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
    const { skills } = planCoursesSchema.parse(plan.graph);
    const courseIds = new Set(skills.flatMap((skill) => skill.courseIds));
    const [firstCourseId, laterCourseId] = [...courseIds];

    const laterFirst = await prisma.planItem.findFirstOrThrow({
      orderBy: { position: "asc" },
      where: {
        kind: "lesson",
        plan: { goalId: goal.id },
        skillId: {
          in: skills
            .filter((skill) => skill.courseIds.includes(laterCourseId ?? ""))
            .map((skill) => skill.skillId),
        },
      },
    });

    expect(laterFirst.scheduledFor?.getTime()).toBeGreaterThan(Date.now() + 14 * MS_PER_DAY);

    const outlined = getStartMock().mock.calls.flatMap(([workflow, args]) =>
      workflow === courseOutlineWorkflow
        ? (args as Parameters<typeof courseOutlineWorkflow>).map((input) => input.courseId)
        : [],
    );

    expect(outlined).toStrictEqual([firstCourseId]);
  });

  it("starts the plan's first lesson as soon as its band lands, without waiting for the rest of the opening", async () => {
    const { goal, user } = await newGoal();
    const lesson = await libraryLessonFixture({ level: "overview" });

    const pollsBeforeStart: number[] = [];

    getStartMock().mockImplementation(async (workflow, args) => {
      if (workflow === lessonContentWorkflow) {
        pollsBeforeStart.push(vi.mocked(sleep).mock.calls.length);
      }

      return runPlacementInline(workflow, args);
    });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      const first = await prisma.planItem.findFirstOrThrow({
        orderBy: { position: "asc" },
        where: { kind: "lesson", plan: { goalId: goal.id } },
      });

      await prisma.$transaction(async (tx) => {
        await markPlanInputsChanged(tx, { goalIds: [goal.id], userIds: [user.id] });
        await tx.planItem.update({ data: { lessonId: lesson.id }, where: { id: first.id } });
      });
    });

    const result = await goalContentWorkflow({ goalId: goal.id });

    expect(result.speculativeLessonIds).toStrictEqual([lesson.id]);

    expect(pollsBeforeStart).toStrictEqual([1]);

    expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
      {
        analytics: { distinctId: user.id, goalId: goal.id },
        forExam: false,
        lessonId: lesson.id,
        planGoalId: goal.id,
        planManifest: expect.objectContaining({
          goalId: goal.id,
          targets: expect.arrayContaining([expect.objectContaining({ lessonId: lesson.id })]),
        }),
        wait: "learner",
      },
    ]);
  });

  it("writes the first lesson of each phase placement may start the learner in", async () => {
    const { goal } = await newGoal({ details: { level: "basic", purpose: "overview" } });
    const [phase] = graph.phases;

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({
        ...graph,
        phases: phase ? [phase, { ...phase, title: `${phase.title} 2` }] : [],
        skills: graph.skills.map((skill, index) => (index < 8 ? skill : { ...skill, phase: 2 })),
      }),
    );

    runOutlinesInline();
    await goalContentWorkflow({ goalId: goal.id });

    const items = await loadPlanLessons(goal.id);

    const phaseStarts = [...new Set(items.map((item) => item.phase))].map(
      (planPhase) => items.find((item) => item.phase === planPhase)?.lessonId,
    );

    const startedLessons = getStartMock()
      .mock.calls.flatMap(([workflow, args]) =>
        workflow === lessonContentWorkflow
          ? (args as Parameters<typeof lessonContentWorkflow>)
          : [],
      )
      .map((input) => input.lessonId);

    expect(phaseStarts).toHaveLength(2);
    expect(startedLessons).toStrictEqual(phaseStarts);
  });

  it("starts the plan's first lesson once other runs' writes stop moving the plan", async () => {
    const { goal, user } = await newGoal();
    runOutlinesInline();

    const createManifest = lookaheadSteps.createGoalGenerationManifestStep;
    const burst = { over: false, started: false };
    let marks: Promise<unknown> = Promise.resolve();

    const markUntilTheRunWaits = async () => {
      while (!burst.over) {
        // oxlint-disable-next-line no-await-in-loop -- each write marks the plan in turn
        await prisma.$transaction((tx) => markPlanInputsChanged(tx, { userIds: [user.id] }));
      }
    };

    const createAsTheRuntimeDoes = async (
      input: Parameters<typeof createManifest>[0],
      attempt = 0,
    ): ReturnType<typeof createManifest> => {
      try {
        return await createManifest(input);
      } catch (error) {
        if (!isPlanConflictError(error) || attempt >= STEP_RETRIES) {
          throw error;
        }

        return createAsTheRuntimeDoes(input, attempt + 1);
      }
    };

    const manifest = vi
      .spyOn(lookaheadSteps, "createGoalGenerationManifestStep")
      .mockImplementation((input) => {
        if (!burst.started) {
          burst.started = true;
          marks = Promise.all(Array.from({ length: 3 }, () => markUntilTheRunWaits()));
        }

        return createAsTheRuntimeDoes(input);
      });

    vi.mocked(sleep).mockImplementation(async () => {
      if (burst.started) {
        burst.over = true;
        await marks;
      }
    });

    try {
      const result = await goalContentWorkflow({ goalId: goal.id });

      const [first] = await loadPlanLessons(goal.id);

      expect(first?.lessonId).toStrictEqual(expect.any(String));
      expect(result.status).toBe("built");
      expect(result.speculativeLessonIds[0]).toBe(first?.lessonId);
    } finally {
      burst.over = true;
      await marks;
      manifest.mockRestore();
    }
  });

  describe.each(WEEKDAYS.map((weekday, day) => ({ day, weekday })))("on a $weekday", ({ day }) => {
    it.each([
      { anonymous: false, learner: "a learner" },
      { anonymous: true, learner: "a guest" },
    ])(
      "writes the plan's new first lesson when placement moves $learner's start",
      async ({ anonymous }) => {
        vi.useFakeTimers({ now: comingWeekday(day), shouldAdvanceTime: true, toFake: ["Date"] });

        onTestFinished(() => {
          vi.useRealTimers();
        });

        const { goal, user } = await newGoal();
        await prisma.user.update({ data: { isAnonymous: anonymous }, where: { id: user.id } });
        runOutlinesInline();
        let testedOut = false;

        vi.mocked(sleep).mockImplementation(async () => {
          if (testedOut || !isGoalReady(goal.id)) {
            return;
          }

          testedOut = true;
          await testOutPlanStart({ goalId: goal.id, lessons: 4, userId: user.id });
        });

        const result = await goalContentWorkflow({ goalId: goal.id });

        expect(testedOut).toBe(true);

        const [moved] = await loadPlanLessons(goal.id);

        expect(moved?.lessonId).toStrictEqual(expect.any(String));
        expect(result.speculativeLessonIds).not.toContain(moved?.lessonId);

        expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
          {
            analytics: { distinctId: user.id, goalId: goal.id },
            forExam: false,
            lessonId: moved?.lessonId,
            planGoalId: goal.id,
            planManifest: expect.objectContaining({
              goalId: goal.id,
              targets: expect.arrayContaining([
                expect.objectContaining({ lessonId: moved?.lessonId }),
              ]),
            }),
            wait: "learner",
          },
        ]);
      },
    );
  });

  it("follows a guest's start only once, so lessons done after it write nothing more ahead", async () => {
    const { goal, user } = await newGoal();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } });
    runOutlinesInline();
    let moves = 0;

    vi.mocked(sleep).mockImplementation(async () => {
      if (moves >= 2 || !isGoalReady(goal.id)) {
        return;
      }

      moves += 1;
      await testOutPlanStart({ goalId: goal.id, lessons: 4, userId: user.id });
    });

    await goalContentWorkflow({ goalId: goal.id });

    expect(moves).toBeGreaterThan(0);

    expect(
      getStartMock().mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow),
    ).toHaveLength(2);
  });

  it("starts a guest's first lesson when an outline publication wakes its opening", async () => {
    const { goal, user } = await newGoal();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      const outlines = getStartMock().mock.calls.flatMap(([workflow, args]) =>
        workflow === courseOutlineWorkflow
          ? (args as Parameters<typeof courseOutlineWorkflow>)
          : [],
      );

      const [first] = outlines;
      expect(first).toBeDefined();

      if (first) {
        await courseOutlineWorkflow(first);
      }
    });

    const result = await goalContentWorkflow({ goalId: goal.id });
    const [first] = await loadPlanLessons(goal.id);

    expect(first?.lessonId).toStrictEqual(expect.any(String));
    expect(result).toMatchObject({ speculativeLessonIds: [first?.lessonId], status: "built" });
    expect(countSleepsBeforeFirstLesson()).toBe(1);

    await expect(
      prisma.planItem.count({ where: { lessonId: { not: null }, plan: { goalId: goal.id } } }),
    ).resolves.toBe(0);
  });

  it("writes only the plan's first lesson ahead for a guest", async () => {
    const { goal, user } = await newGoal();
    const [phase] = graph.phases;
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } });

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({
        ...graph,
        phases: phase ? [phase, { ...phase, title: `${phase.title} 2` }] : [],
        skills: graph.skills.map((skill, index) => (index < 8 ? skill : { ...skill, phase: 2 })),
      }),
    );

    runOutlinesInline();

    const result = await goalContentWorkflow({ goalId: goal.id });

    expect(countSleepsBeforeFirstLesson()).toBe(0);

    const [first] = await loadPlanLessons(goal.id);
    expect(first?.lessonId).toStrictEqual(expect.any(String));

    expect(result).toMatchObject({ speculativeLessonIds: [first?.lessonId], status: "built" });

    expect(
      getStartMock().mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow),
    ).toStrictEqual([
      [
        lessonContentWorkflow,
        [expect.objectContaining({ lessonId: first?.lessonId, wait: "learner" })],
      ],
    ]);

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({ forGuest: true }),
    ]);

    await expect(
      prisma.planItem.count({ where: { lessonId: { not: null }, plan: { goalId: goal.id } } }),
    ).resolves.toBe(0);

    expect(getStartMock().mock.calls.some(([workflow]) => workflow === courseDetailsWorkflow)).toBe(
      false,
    );
  });

  it.each([false, true])(
    "prepares a started course's published plan only in its initial run (rebuild: %s)",
    async (rebuild) => {
      const course = await courseFixture({ isPublished: true, visibility: "public" });

      const bands = await courseBandsFixture({
        courseId: course.id,
        levels: ["overview", "beginner", "intermediate", "advanced"],
      });

      const { goal } = await newGoal({
        details: { courseStart: { chapterId: null }, level: "none" },
        primaryCourseId: course.id,
      });

      await expect(
        goalContentWorkflow({ goalId: goal.id, platform: "ios", rebuild }),
      ).resolves.toMatchObject({ status: rebuild ? "ready" : "prepared" });

      const items = await prisma.planItem.findMany({
        orderBy: { position: "asc" },
        where: { kind: "lesson", plan: { goalId: goal.id } },
      });

      expect(items.map((item) => item.lessonId)).toStrictEqual(
        rebuild ? [] : bands.map((band) => band.lesson.id),
      );

      expect(generateWholeSkillGraph).not.toHaveBeenCalled();

      const createdPlatforms = vi
        .mocked(trackServerEvent)
        .mock.calls.filter(([event]) => event.name === "Plan Created")
        .map(([event]) => event.shared.platform);

      expect(createdPlatforms).toStrictEqual(rebuild ? [] : ["ios"]);

      await expect(
        prisma.plan.findUniqueOrThrow({ select: { setupTasks: true }, where: { goalId: goal.id } }),
      ).resolves.toStrictEqual({ setupTasks: [] });
    },
  );

  it("writes a started course's curriculum into that course, even when the graph names others", async () => {
    const token = crypto.randomUUID().slice(0, 8);

    const course = await courseFixture({
      isPublished: true,
      title: `Robotics ${token}`,
      visibility: "public",
    });

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({
        ...graph,
        courses: [
          ...graph.courses,
          {
            countrySpecific: false,
            key: "electronics",
            levels: ["overview"],
            title: `Electronics ${token}`,
          },
        ],
        skills: graph.skills.map((skill, index) =>
          index % 2 === 0 ? skill : { ...skill, course: "electronics" },
        ),
      }),
    );

    const { goal } = await newGoal({
      details: { courseStart: { chapterId: null } },
      primaryCourseId: course.id,
      prompt: course.title,
      title: course.title,
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
    const { skills } = planCoursesSchema.parse(plan.graph);

    expect(skills.length).toBeGreaterThan(0);
    expect(skills.map((skill) => skill.courseIds)).toStrictEqual(skills.map(() => [course.id]));

    await expect(
      prisma.course.count({
        where: {
          title: { in: [`Electronics ${token}`, ...graph.courses.map((item) => item.title)] },
        },
      }),
    ).resolves.toBe(0);

    expect(classifyGoalSpecificity).not.toHaveBeenCalled();

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      primaryCourseId: course.id,
    });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({
        courseId: course.id,
        forGuest: false,
        scope: expect.objectContaining({ ownerId: null }),
      }),
    ]);
  });

  it("writes ahead once for a goal that came with its plan: missing outlines, placement and first lessons", async () => {
    const { goal } = await newGoal();

    const [course, skills] = await Promise.all([
      courseFixture(),
      Promise.all([skillFixture({ level: "beginner" }), skillFixture({ level: "beginner" })]),
    ]);

    const plan = await prisma.plan.update({
      data: {
        graph: {
          phases: [{ milestone: null, name: "Phase 1" }],
          skills: skills.map((skill) => ({
            area: null,
            courseIds: [course.id],
            lessons: 1,
            name: skill.name,
            phase: 0,
            skillId: skill.id,
            weight: null,
          })),
        },
      },
      where: { goalId: goal.id },
    });

    await Promise.all(
      skills.map((skill, position) =>
        planItemFixture({ planId: plan.id, position, scheduledFor: new Date(), skillId: skill.id }),
      ),
    );

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "prepared",
    });

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({
        bands: [expect.objectContaining({ level: "beginner" })],
        courseId: course.id,
        forGuest: false,
        waitedSkillId: skills[0]?.id,
      }),
    ]);

    await expect(
      prisma.item.count({ where: { skillId: { in: skills.map((skill) => skill.id) } } }),
    ).resolves.toBeGreaterThan(0);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ placementPreparedAt: expect.any(Date) });

    expect(getStreamedEvents().at(-1)).toMatchObject({ status: "completed", step: "goalReady" });

    vi.mocked(generateItems).mockClear();
    vi.mocked(generatePlacementItems).mockClear();

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    expect(generateItems).not.toHaveBeenCalled();
    expect(generatePlacementItems).not.toHaveBeenCalled();
  });

  it("leaves a guest's plan that came with the goal without the courses' background work", async () => {
    const { goal, user } = await newGoal();

    const [course, skill] = await Promise.all([
      courseFixture(),
      skillFixture({ level: "beginner" }),
      prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } }),
    ]);

    const plan = await prisma.plan.update({
      data: {
        graph: {
          phases: [{ milestone: null, name: "Phase 1" }],
          skills: [
            {
              area: null,
              courseIds: [course.id],
              lessons: 1,
              name: skill.name,
              phase: 0,
              skillId: skill.id,
              weight: null,
            },
          ],
        },
      },
      where: { goalId: goal.id },
    });

    await planItemFixture({
      planId: plan.id,
      position: 0,
      scheduledFor: new Date(),
      skillId: skill.id,
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      speculativeLessonIds: [],
      status: "prepared",
    });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({ courseId: course.id, forGuest: true }),
    ]);
  });

  it("starts a language goal's level test with its curriculum, and a failed start never fails it", async () => {
    const { goal, user } = await newGoal({
      kind: "language",
      language: "pt",
      targetLanguage: "ja",
    });

    getStartMock().mockImplementation(async (workflow, args) => {
      if (workflow === levelTestBankWorkflow) {
        throw new Error("Queue unavailable");
      }

      return runPlacementInline(workflow, args);
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].serviceTier).toBe("priority");

    expect(start).toHaveBeenCalledWith(
      levelTestBankWorkflow,
      [
        {
          analytics: { distinctId: user.id, goalId: goal.id, platform: undefined },
          pair: { language: "pt", targetLanguage: "ja" },
        },
      ],
      { experimental_hook: { token: "level-test-bank:pt:ja" } },
    );
  });

  it("publishes a language's alphabet lesson with a clip per letter, and owes its review instead of waiting for it", async () => {
    const { goal, user } = await newGoal({
      kind: "language",
      language: "pt",
      targetLanguage: "ru",
    });

    vi.mocked(generateLanguageAudio).mockResolvedValue({
      data: {
        audio: new Uint8Array([1, 2, 3]),
        durationMs: 900,
        format: "mp3",
        provenance: taskResult(null, "google/gemini-3.8-flash-tts").provenance,
      },
      error: null,
    });

    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${pathname}`,
    }));

    vi.mocked(generateAlphabetLesson).mockResolvedValue(
      taskResult(
        {
          canDo: "Leia e pronuncie в e х.",
          description: "Suas primeiras letras russas.",
          intro: [{ text: "Leia da esquerda para a direita.", title: "Direção" }],
          letters: [
            ["в", "v", "ва"],
            ["х", "kh", "ха"],
          ].map(([symbol = "", readingAid = "", audioText = ""]) => ({
            audioText,
            forms: [],
            ipa: `/${readingAid}/`,
            pronunciation: `Como ${readingAid}; ouça ${audioText}.`,
            readingAid,
            symbol,
          })),
          script: "Cirílico",
          summary: ["Leia uma letra por vez."],
          title: "Primeiras letras russas",
        },
        "openai/gpt-6-luna",
      ),
    );

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    const lesson = await prisma.lesson.findUniqueOrThrow({
      include: { steps: { orderBy: { position: "asc" }, where: { kind: "alphabet" } } },
      where: { languageIdentity: { identityKey: "alphabet:ru-Cyrl", language: "pt" } },
    });

    expect(lesson.contentStatus).toBe("completed");

    expect(generateAlphabetLesson).toHaveBeenCalledWith(
      expect.objectContaining({ serviceTier: "priority" }),
    );

    expect(vi.mocked(generateLanguageAudio).mock.calls.map(([input]) => input.text)).toStrictEqual([
      "ва",
      "ха",
    ]);

    expect(lesson.steps.map((step) => step.content)).toMatchObject([
      { audioUrl: expect.stringContaining("https://blob.test/"), symbol: "в" },
      { audioUrl: expect.stringContaining("https://blob.test/"), symbol: "х" },
    ]);

    expect(checkLessonQuality).not.toHaveBeenCalled();

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toMatchObject([
      { key: `${lesson.id}:1`, kind: "reviewAlphabetLesson" },
    ]);
  });

  it("plans a later learner who typed the same words from the first one's graph, whatever their goal's title, and tags that graph's skills once", async () => {
    const answers = italianAnswers();

    const first = await newGoal({
      ...answers,
      details: { answered: ["reason", "level"], level: "basic" },
      title: "Falar italiano com fluência",
    });

    await goalContentWorkflow({ goalId: first.goal.id });
    vi.mocked(generateWholeSkillGraph).mockClear();

    const firstPlanSkillIds = planSkillIdsOf(
      await prisma.plan.findUniqueOrThrow({ where: { goalId: first.goal.id } }),
    );

    expect(skillLevelRuns()).toStrictEqual([
      [
        skillLevelsWorkflow,
        [
          {
            analytics: expect.objectContaining({ goalId: first.goal.id }),
            skillIds: expect.arrayContaining(firstPlanSkillIds),
            wait: "soon",
          },
        ],
        { experimental_hook: { token: "skill-levels:test-run-id" } },
      ],
    ]);

    const later = await newGoal({
      ...answers,
      details: { answered: ["reason", "level"], level: "B1+", levelTest: { answers: [] } },
      title: "Ficar fluente em italiano",
    });

    await goalContentWorkflow({ goalId: later.goal.id });

    const [firstPlan, laterPlan] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: first.goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: later.goal.id } }),
    ]);

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    expect(planSkillIdsOf(laterPlan)).toStrictEqual(planSkillIdsOf(firstPlan));
    expect(skillLevelRuns()).toHaveLength(1);
    expect(checkMemberCoverage).not.toHaveBeenCalled();
    expect(laterPlan.membersCheckedAt).toBeInstanceOf(Date);
  });

  it("plans two learners who answered the same at once from one graph", async () => {
    const answers = italianAnswers();

    vi.mocked(generateWholeSkillGraph)
      .mockResolvedValueOnce(graphResult(inEveryBand(isolatedGraph())))
      .mockResolvedValueOnce(graphResult(inEveryBand(isolatedGraph())));

    const learners = await Promise.all([newGoal(answers), newGoal(answers)]);
    await Promise.all(learners.map(({ goal }) => goalContentWorkflow({ goalId: goal.id })));

    const [plans, goals] = await Promise.all([
      Promise.all(
        learners.map(({ goal }) => prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } })),
      ),
      prisma.goal.findMany({ where: { id: { in: learners.map(({ goal }) => goal.id) } } }),
    ]);

    const [first, second] = plans.map((plan) => planSkillIdsOf(plan));

    expect(generateWholeSkillGraph).toHaveBeenCalledTimes(2);
    expect(first?.length).toBeGreaterThan(0);
    expect(second).toStrictEqual(first);
    expect(new Set(goals.map((goal) => goal.primaryCourseId)).size).toBe(1);
  });

  it("writes a private course on the cheaper model for a goal too specific to share", async () => {
    const { goal, user } = await newGoal();

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult(
        { generalGoal: null, personalDetails: ["My thesis"], privateCourse: true },
        "openai/gpt-6-luna",
      ),
    );

    await goalContentWorkflow({ goalId: goal.id });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].model).toBe("openai/gpt-6-luna");

    await expect(
      prisma.goal.findUniqueOrThrow({ include: { primaryCourse: true }, where: { id: goal.id } }),
    ).resolves.toMatchObject({ primaryCourse: { userId: user.id, visibility: "private" } });
  });

  it("waits for research to read a class test's own material before its graph, saying so", async () => {
    const { goal, user } = await newGoal({ kind: "exam" });

    const [blueprint, slides] = await Promise.all([
      examBlueprintFixture({ name: "Immunology board exam" }),
      sourceFixture({
        extractedText: "Slide 1: Innate immunity. Slide 2: Vaccines",
        kind: "upload",
        title: "Class slides",
        visibility: "private",
      }),
    ]);

    await learnerSourceFixture({ goalId: goal.id, sourceId: slides.id, userId: user.id });

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({ examWeights: [], missing: [], placements: [] }, "google/gemini-3.8-flash"),
    );

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as never);

    vi.mocked(sleep).mockImplementationOnce(async () => {
      expect(generateWholeSkillGraph).not.toHaveBeenCalled();

      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });

      vi.mocked(getRun).mockReturnValue({
        exists: Promise.resolve(true),
        status: Promise.resolve("completed"),
      } as never);
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0]).toMatchObject({
      context: expect.stringContaining("Slide 2: Vaccines"),
      examBlueprint: expect.objectContaining({ name: "Immunology board exam" }),
      goalKind: "exam",
    });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].serviceTier).toBe("priority");

    expect(checkCoverage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        goalKind: "exam",
        references: [expect.objectContaining({ title: "Class slides" })],
      }),
    );

    const plan = await loadPlacementPlan(goal.id);

    await expect(
      prisma.item.count({
        where: { examBlueprintId: null, skillId: { in: plan.skills.map((skill) => skill.id) } },
      }),
    ).resolves.toBeGreaterThan(0);

    const events = getStreamedEvents().map(
      (event) => `${String(event.step)}:${String(event.status)}`,
    );

    expect(events.filter((event) => !event.startsWith("warmUp")).slice(1, 4)).toStrictEqual([
      "readExamNotice:started",
      "readExamNotice:completed",
      "buildSkillGraph:started",
    ]);
  });

  it("waits for research to decide a learn goal's product, then titles its course for it and makes the product's course", async () => {
    const { goal } = await newGoal();
    const brand = await brandFixture({ name: "Acme" });
    const name = `Gizmo ${crypto.randomUUID().slice(0, 8)}`;
    const product = await productFixture({ name, organizationId: brand.id });
    const built = isolatedGraph();

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({
        ...built,
        courses: built.courses.map((course, index) =>
          index === 0 ? { ...course, title: name } : course,
        ),
      }),
    );

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as never);

    vi.mocked(sleep).mockImplementationOnce(async () => {
      expect(generateWholeSkillGraph).not.toHaveBeenCalled();

      await prisma.goal.update({
        data: { productCheckedAt: new Date(), productId: product.id },
        where: { id: goal.id },
      });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].product).toStrictEqual({
      brand: "Acme",
      courseTitle: name,
      name,
    });

    const { primaryCourse } = await prisma.goal.findUniqueOrThrow({
      include: { primaryCourse: true },
      where: { id: goal.id },
    });

    expect(primaryCourse).toMatchObject({
      isPinned: false,
      organizationId: brand.id,
      productId: product.id,
      title: name,
    });
  });

  it("starts the release update of the product's main course a new goal lands on while it's behind", async () => {
    const brand = await brandFixture();
    const name = `Gizmo ${crypto.randomUUID().slice(0, 8)}`;
    const product = await productFixture({ name, organizationId: brand.id });

    const [older] = await Promise.all([
      productReleaseFixture({ productId: product.id, releasedAt: new Date("2025-01-10") }),
      productReleaseFixture({
        name: `${name} 2`,
        productId: product.id,
        releasedAt: new Date("2026-01-10"),
      }),
    ]);

    const main = await courseFixture({
      organizationId: brand.id,
      productId: product.id,
      productReleaseId: older.id,
      title: name,
    });

    const { goal } = await newGoal({ productCheckedAt: new Date(), productId: product.id });
    const built = isolatedGraph();
    const last = built.courses.length - 1;

    // Not the goal's first course, so the goal follows it only once its plan maps skills to it.
    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({
        ...built,
        courses: built.courses.map((course, index) =>
          index === last ? { ...course, title: name } : course,
        ),
      }),
    );

    await goalContentWorkflow({ goalId: goal.id });

    const started = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === courseReleaseWorkflow)
      .map(([, args]) => args);

    expect(started).toStrictEqual([[{ courseId: main.id }]]);
  });

  it("starts the release update of a published main course a learner starts while it's behind", async () => {
    const brand = await brandFixture();
    const product = await productFixture({ organizationId: brand.id });

    const [older] = await Promise.all([
      productReleaseFixture({ productId: product.id, releasedAt: new Date("2025-01-10") }),
      productReleaseFixture({ productId: product.id, releasedAt: new Date("2026-01-10") }),
    ]);

    const main = await courseFixture({
      isPublished: true,
      organizationId: brand.id,
      productId: product.id,
      productReleaseId: older.id,
      visibility: "public",
    });

    await courseBandsFixture({
      courseId: main.id,
      levels: ["overview", "beginner", "intermediate", "advanced"],
    });

    const { goal } = await newGoal({
      details: { courseStart: { chapterId: null }, level: "none" },
      primaryCourseId: main.id,
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "prepared",
    });

    const started = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === courseReleaseWorkflow)
      .map(([, args]) => args);

    expect(started).toStrictEqual([[{ courseId: main.id }]]);
  });

  it("builds an exam's graph at once when onboarding already found its current blueprint, whatever instructions read it", async () => {
    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      name: "Immunology board exam",
      promptVersion: "older-instructions",
    });

    const { goal } = await newGoal({ examBlueprintId: blueprint.id, kind: "exam" });

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as never);

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0]).toMatchObject({
      examBlueprint: expect.objectContaining({ name: "Immunology board exam" }),
      serviceTier: "priority",
    });

    expect(getStreamedEvents().some((event) => event.step === "readExamNotice")).toBe(false);

    expect(checkCoverage).not.toHaveBeenCalled();
    expect(checkMemberCoverage).not.toHaveBeenCalled();
  });

  it("plans a later learner of the same notice from the exam's graph, whatever prompt wrote it and after its first learner left, without writing one", async () => {
    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      name: "Immunology board exam",
    });

    const written = graphResult(graph);

    vi.mocked(generateWholeSkillGraph).mockResolvedValue({
      ...written,
      provenance: { ...written.provenance, promptVersion: "older-instructions" },
    });

    const earlier = await newGoal({ examBlueprintId: blueprint.id, kind: "exam" });
    await goalContentWorkflow({ goalId: earlier.goal.id });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0]).toMatchObject({
      context: "Content country: BR",
      goal: "Immunology board exam",
      ownLevel: undefined,
    });

    const [earlierGoal, earlierPlan] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: earlier.goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: earlier.goal.id } }),
    ]);

    await prisma.user.delete({ where: { id: earlierGoal.userId } });

    const [later, otherLevel] = await Promise.all([
      newGoal({ examBlueprintId: blueprint.id, kind: "exam" }),
      newGoal({
        details: { level: "advanced", purpose: "overview" },
        examBlueprintId: blueprint.id,
        kind: "exam",
      }),
    ]);

    vi.mocked(generateWholeSkillGraph).mockClear();
    vi.mocked(generatePlacementItems).mockClear();
    vi.mocked(generateSearchTerms).mockClear();

    await expect(goalContentWorkflow({ goalId: later.goal.id })).resolves.toMatchObject({
      status: "built",
    });

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    expect(generateSearchTerms).not.toHaveBeenCalled();
    expect(generatePlacementItems).not.toHaveBeenCalled();

    const [laterGoal, laterPlan] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: later.goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: later.goal.id } }),
    ]);

    expect(planSkillIdsOf(laterPlan)).toStrictEqual(planSkillIdsOf(earlierPlan));
    expect(laterGoal.primaryCourseId).toBe(earlierGoal.primaryCourseId);

    expect(laterPlan.generatedAt?.getTime()).toBeGreaterThan(
      earlierPlan.generatedAt?.getTime() ?? 0,
    );

    await goalContentWorkflow({ goalId: otherLevel.goal.id });

    const [otherLevelGoal, otherLevelPlan] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: otherLevel.goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: otherLevel.goal.id } }),
    ]);

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    expect(planSkillIdsOf(otherLevelPlan)).toStrictEqual(planSkillIdsOf(earlierPlan));
    expect(otherLevelGoal.primaryCourseId).toBe(earlierGoal.primaryCourseId);
  });

  it("builds a new exam's graph from the exam as understood without waiting for research, and keeps the plan when research reads no notice", async () => {
    const { goal } = await newGoal({
      details: { examName: "Immunology board exam", examYear: 2027, level: "basic" },
      kind: "exam",
    });

    const order: string[] = [];
    const outlinesBefore: number[] = [];

    vi.mocked(generateWholeSkillGraph).mockImplementation(async () => {
      order.push("graph");
      return graphResult(graph);
    });

    researchEndsWhenAsked(async () => {
      order.push("research ended");

      outlinesBefore.push(
        getStartMock().mock.calls.filter(([workflow]) => workflow === courseOutlineWorkflow).length,
      );
    });

    await expect(
      goalContentWorkflow({ goalId: goal.id, researchId: "research-run" }),
    ).resolves.toMatchObject({ status: "built" });

    expect(order).toStrictEqual(["graph", "research ended"]);

    const [params] = vi.mocked(generateWholeSkillGraph).mock.calls[0] ?? [];

    expect(params).toMatchObject({
      context: undefined,
      examBlueprint: undefined,
      goal: "Immunology board exam",
      goalKind: "exam",
      ownLevel: undefined,
      serviceTier: "priority",
    });

    expect(getStreamedEvents().some((event) => event.step === "readExamNotice")).toBe(false);

    expect(checkCoverage).not.toHaveBeenCalled();

    expect(
      getStartMock().mock.calls.filter(([workflow]) => workflow === courseOutlineWorkflow),
    ).toHaveLength(outlinesBefore[0] ?? -1);
  });

  it("holds a new exam's plan on the notice's reading from the moment it's saved, while its setup still runs", async () => {
    const { goal, user } = await newGoal({
      details: { answered: [], examName: "Immunology board exam", level: "basic" },
      kind: "exam",
    });

    await Promise.all([
      learningProfileFixture({ memoryEnabled: true, userId: user.id }),
      memoryFactFixture({
        category: "routine",
        statement: "Never studies on Sundays",
        userId: user.id,
      }),
    ]);

    const noticeDuringSetup: PlanView["notice"][] = [];

    vi.mocked(fitPlanToRoutineFacts).mockImplementation(async () => {
      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

      noticeDuringSetup.push(
        getNoticeWaitState({ noticeWaitUntil: plan.noticeWaitUntil, now: new Date() }),
      );

      return taskResult({ operations: [], reason: "Nothing to fit." });
    });

    researchEndsWhenAsked(async () => {});

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(noticeDuringSetup).toStrictEqual(["reading"]);
  });

  it("reconciles a new exam's plan with the notice research reads: adds what it missed once, corrects weights and plans to the exam's day", async () => {
    const { goal } = await newGoal({
      details: { examName: "Immunology board exam", level: "basic" },
      kind: "exam",
    });

    const examDay = new Date(Date.now() + 120 * MS_PER_DAY).toISOString().slice(0, 10);

    const blueprint = await examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [{ citation, date: examDay, kind: "exam", label: "Exam day", startTime: null }],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: Number(examDay.slice(0, 4)),
      },
      name: "Immunology board exam",
      structure: examStructure(["Antibody structure", "Vaccines", "Immune recognition"]),
    });

    const weighted = {
      ...graph,
      skills: graph.skills.map((skill) => ({ ...skill, examWeight: 3 })),
    };

    const [vaccines, reweighted] = weighted.skills;
    const suffix = crypto.randomUUID().slice(0, 8);
    const missed = `Describe how antibodies are built ${suffix}`;
    const twin = `Explain how antibodies are built ${suffix}`;

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(graphResult(weighted));

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult(
        {
          examWeights: [{ examWeight: 1, key: reweighted?.key ?? "" }],
          missing: [
            {
              area: "Immunology",
              description: "Heavy and light chains, and the part that binds the antigen.",
              estimatedLessons: 5,
              examWeight: 5,
              name: missed,
              prerequisites: [],
              reference: "Immunology board exam",
              syllabusLine: "Antibody structure",
              topics: ["Antibody structure"],
            },
            {
              area: "Immunology",
              description: "The chains an antibody is made of and where it binds the antigen.",
              estimatedLessons: 5,
              examWeight: 5,
              name: twin,
              prerequisites: [],
              reference: "Immunology board exam",
              syllabusLine: "Antibody structure",
              topics: ["Antibody structure"],
            },
          ],
          placements: [
            { area: "Immunology", key: vaccines?.key ?? "", topics: ["Vaccines"] },
            { area: "Immunology", key: reweighted?.key ?? "", topics: ["Immune recognition"] },
          ],
        },
        "google/gemini-3.8-flash",
      ),
    );

    vi.mocked(decideLibraryIdentity).mockImplementation(async ({ candidates, subject }) => ({
      match:
        subject.item.title === twin && candidates[0]
          ? { id: candidates[0].id, model: "test/jev", probability: 0.9 }
          : null,
      verdicts: [],
    }));

    const testedOut: string[] = [];
    const preparedAt: (Date | null)[] = [];

    researchEndsWhenAsked(async () => {
      const opening = await prisma.planItem.findMany({
        orderBy: { position: "asc" },
        take: 2,
        where: { kind: "lesson", plan: { goalId: goal.id } },
      });

      await prisma.planItem.updateMany({
        data: { status: "testedOut" },
        where: { id: { in: opening.map((item) => item.id) } },
      });

      testedOut.push(...opening.map((item) => item.id));

      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
      preparedAt.push(plan.placementPreparedAt);

      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].examBlueprint).toBeUndefined();

    expect(checkCoverage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        goalKind: "exam",
        references: [
          {
            text: expect.stringContaining(
              "S1. Immunology (weight 100%)\n  S1.1 Antibody structure\n  S1.2 Vaccines",
            ),
            title: "Immunology board exam",
          },
        ],
        skills: expect.arrayContaining([
          expect.objectContaining({ examWeight: 3, key: reweighted?.key }),
        ]),
      }),
    );

    const [plan, stored, added, corrected, items] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.skill.findFirstOrThrow({ where: { name: missed } }),
      prisma.skill.findFirstOrThrow({ where: { name: reweighted?.name } }),
      prisma.planItem.findMany({ where: { plan: { goalId: goal.id } } }),
    ]);

    expect(decideLibraryIdentity).toHaveBeenCalledWith(
      expect.objectContaining({
        candidates: [expect.objectContaining({ item: expect.objectContaining({ title: missed }) })],
        subject: expect.objectContaining({ item: expect.objectContaining({ title: twin }) }),
      }),
    );

    await expect(prisma.skill.count({ where: { name: twin } })).resolves.toBe(0);

    const { skills } = planWeightsSchema.parse(plan.graph);

    expect(skills).toHaveLength(3);
    expect(skills[0]).toStrictEqual({ skillId: added.id, weight: 5 });

    expect(planPlacesSchema.parse(plan.graph).skills.slice(0, 2)).toStrictEqual([
      { area: "Immunology", topics: ["Antibody structure"] },
      { area: "Immunology", topics: ["Vaccines"] },
    ]);

    expect(skills.find((skill) => skill.skillId === corrected.id)?.weight).toBe(1);

    expect(
      skills
        .filter((skill) => skill.skillId !== added.id && skill.skillId !== corrected.id)
        .every((skill) => skill.weight === 3),
    ).toBe(true);

    expect(items.find((item) => item.skillId === added.id)).toMatchObject({
      lessonId: null,
      status: "todo",
    });

    expect(
      items.filter((item) => testedOut.includes(item.id)).map((item) => item.status),
    ).toStrictEqual(["testedOut", "testedOut"]);

    expect(stored.targetDate?.toISOString().slice(0, 10)).toBe(examDay);
    expect(plan.noticeWaitUntil).toBeNull();

    await expect(
      prisma.planChange.count({ where: { plan: { goalId: goal.id }, status: "proposed" } }),
    ).resolves.toBe(0);

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({
        bands: expect.arrayContaining([
          expect.objectContaining({
            skills: expect.arrayContaining([expect.objectContaining({ id: added.id })]),
          }),
        ]),
        forGuest: false,
      }),
    ]);

    await expect(
      prisma.item.count({ where: { examBlueprintId: null, skillId: added.id } }),
    ).resolves.toBeGreaterThan(0);

    expect(plan.placementPreparedAt).toStrictEqual(preparedAt[0]);

    const events = getStreamedEvents().map(
      (event) => `${String(event.step)}:${String(event.status)}`,
    );

    expect(events.filter((event) => event.startsWith("preparePlacement"))).toStrictEqual([
      "preparePlacement:started",
    ]);

    expect(events.filter((event) => event === "createPlan:completed")).toHaveLength(1);
  });

  it("writes a subject absent from the early draft as a sized section", async () => {
    const { goal } = await newGoal({ details: { examName: "Board exam" }, kind: "exam" });
    const area = "Statistics";
    const name = `Compare sampling methods ${crypto.randomUUID().slice(0, 8)}`;
    const title = `Statistics ${crypto.randomUUID().slice(0, 8)}`;
    const topics = ["Random samples", "Sampling bias"];

    const known = {
      ...examStructure([]).subjects[0],
      citation,
      name: "Immunology",
      topics: ["Vaccines"],
    };

    const blueprint = await examBlueprintFixture({
      name: "Board exam",
      structure: { ...examStructure([]), subjects: [known, { ...known, name: area, topics }] },
    });

    const [opening] = graph.skills;

    if (!opening) {
      throw new Error("Expected the draft opening skill.");
    }

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({
        examWeights: [],
        missing: [],
        placements: [{ area: "Immunology", key: opening.key, topics: ["Vaccines"] }],
      }),
    );

    mockNoticeSubjectWriter({
      area,
      courseTitle: title,
      lessonCount: 14,
      skillName: name,
      topicIds: ["S2.1", "S2.2"],
    });

    researchEndsWhenAsked(async () => {
      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(generateSkillGraphSection).toHaveBeenCalledOnce();
    expect(checkCoverage).toHaveBeenCalledOnce();

    const [plan, shared, course] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.examSkillGraph.findUniqueOrThrow({ where: { examBlueprintId: blueprint.id } }),
      prisma.course.findFirstOrThrow({ where: { title } }),
    ]);

    const sizes = z.object({
      skills: z.array(
        z.object({
          area: z.string(),
          courseIds: z.array(z.string()),
          lessons: z.number(),
          name: z.string(),
          topics: z.array(z.string()).optional(),
        }),
      ),
    });

    for (const stored of [plan, shared]) {
      expect(sizes.parse(stored.graph).skills.filter((skill) => skill.area === area)).toStrictEqual(
        [{ area, courseIds: [course.id], lessons: 14, name, topics }],
      );
    }
  });

  it("writes every missing notice subject within six section calls", async () => {
    const { goal } = await newGoal({ details: { examName: "Board exam" }, kind: "exam" });

    const known = {
      citation,
      name: "Immunology",
      questions: null,
      topics: ["Vaccines"],
      weight: 1,
    };

    const sections = Array.from({ length: 8 }, (_, index) => ({
      area: `Statistics ${index + 1}`,
      course: "notice-course",
      estimatedLessons: 10,
      phases: [1],
      skills: 1,
      subject: `S${index + 2}`,
    }));

    const subjects = sections.map(({ area }) => ({
      ...known,
      name: area,
      topics: [`${area} methods`],
    }));

    const blueprint = await examBlueprintFixture({
      name: "Board exam",
      structure: { ...examStructure([]), subjects: [known, ...subjects] },
    });

    const { data: _, ...result } = taskResult(null);
    const level = "beginner";

    vi.mocked(generateSkillGraphFrame).mockResolvedValue({
      ...result,
      output: {
        courses: [
          {
            countrySpecific: false,
            key: "notice-course",
            levels: [level],
            title: `Statistics ${goal.id}`,
          },
        ],
        phases: [{ milestone: "Apply the tested ideas", title: "Foundations" }],
        sections,
      },
    });

    vi.mocked(generateSkillGraphSection).mockImplementation(async ({ part }) => ({
      ...result,
      output: {
        skills: part.sections.map(({ area, course, subject }) => ({
          area,
          course,
          description: `Use ${area} methods.`,
          estimatedLessons: 10,
          examWeight: 3,
          key: subject,
          level,
          name: `Use ${area} methods ${goal.id}`,
          outcome: false,
          phase: 1,
          prerequisites: [],
          topics: [`${subject}.1`],
        })),
      },
    }));

    researchEndsWhenAsked(async () => {
      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    expect(planPlacesSchema.parse(plan.graph).skills).toStrictEqual(
      expect.arrayContaining(subjects.map(({ name, topics }) => ({ area: name, topics }))),
    );

    expect(generateSkillGraphSection).toHaveBeenCalledTimes(6);
  });

  it("follows a late notice and asks separately about its date", async () => {
    const { goal, user } = await newGoal({
      details: { examName: "Late board exam", level: "basic" },
      kind: "exam",
    });

    const examDay = new Date(Date.now() + 120 * MS_PER_DAY).toISOString().slice(0, 10);

    const blueprint = await examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [{ citation, date: examDay, kind: "exam", label: "Exam day", startTime: null }],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: Number(examDay.slice(0, 4)),
      },
      name: "Late board exam",
      structure: examStructure(["Antibody structure", "Vaccines"]),
    });

    const missed = `Describe how antibodies are built ${crypto.randomUUID().slice(0, 8)}`;

    const [opening] = graph.skills;

    if (!opening) {
      throw new Error("The graph needs an opening skill");
    }

    const strategy = {
      ...opening,
      area: "Exam strategy",
      examWeight: null,
      key: "extra:time-limit",
      name: `Plan time during the exam ${crypto.randomUUID().slice(0, 8)}`,
      prerequisites: [],
      topics: [],
    };

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(
      graphResult({ ...graph, extraSkills: [strategy] }),
    );

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult(
        {
          examWeights: [],
          missing: [
            {
              area: "Immunology",
              description: "Heavy and light chains, and the part that binds the antigen.",
              estimatedLessons: 5,
              examWeight: 5,
              name: missed,
              prerequisites: [],
              reference: "Late board exam",
              syllabusLine: "Antibody structure",
              topics: ["Antibody structure"],
            },
          ],
          placements: [],
        },
        "google/gemini-3.8-flash",
      ),
    );

    const waited: (Date | null)[] = [];

    researchEndsWhenAsked(async () => {
      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
      waited.push(plan.noticeWaitUntil);

      await prisma.plan.update({
        data: { noticeWaitUntil: new Date(Date.now() - 1000) },
        where: { goalId: goal.id },
      });

      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    const proposeNotice = noticeSteps.proposeNoticeChangeStep;
    const firstProposal = { underWay: true };

    const proposeWhileMarked = async (input: Parameters<typeof proposeNotice>[0]) => {
      const marks = (async () => {
        while (firstProposal.underWay) {
          // oxlint-disable-next-line no-await-in-loop -- each write marks the plan in turn
          await prisma.$transaction((tx) => markPlanInputsChanged(tx, { userIds: [user.id] }));
        }
      })();

      try {
        await proposeNotice(input);
      } finally {
        firstProposal.underWay = false;
        await marks;
      }
    };

    const proposeAsTheRuntimeDoes = async (
      input: Parameters<typeof proposeNotice>[0],
      attempt = 0,
    ): Promise<void> => {
      try {
        await (attempt === 0 ? proposeWhileMarked(input) : proposeNotice(input));
      } catch (error) {
        if (!isPlanConflictError(error) || attempt >= STEP_RETRIES) {
          throw error;
        }

        await proposeAsTheRuntimeDoes(input, attempt + 1);
      }
    };

    const proposals: Promise<void>[] = [];

    const proposal = vi
      .spyOn(noticeSteps, "proposeNoticeChangeStep")
      .mockImplementation((input) => {
        const call = proposeAsTheRuntimeDoes(input);
        proposals.push(call);
        return call;
      });

    try {
      await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });
    } finally {
      firstProposal.underWay = false;
      await Promise.allSettled(proposals);
      proposal.mockRestore();
    }

    expect(proposals).not.toHaveLength(0);
    expect(waited[0]?.getTime()).toBeGreaterThan(Date.now());

    const [plan, stored, added, changes] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.skill.findFirstOrThrow({ where: { name: missed } }),
      prisma.planChange.findMany({ where: { plan: { goalId: goal.id } } }),
    ]);

    expect(planWeightsSchema.parse(plan.graph).skills.map((skill) => skill.skillId)).toContain(
      added.id,
    );

    expect(plan.graph).toMatchObject({
      extraSkills: [{ area: strategy.area, name: strategy.name }],
    });

    expect(plan.graph).not.toMatchObject({
      skills: expect.arrayContaining([expect.objectContaining({ name: strategy.name })]),
    });

    expect(stored.targetDate).toBeNull();
    expect(plan.noticeWaitUntil).toBeNull();

    const dateProposal = changes.find((change) => change.status === "proposed");

    expect(dateProposal).toMatchObject({
      payload: {
        operations: [{ estimated: false, kind: "setNoticeDate", targetDate: examDay }],
        source: "notice",
      },
    });

    const applied = changes.find((change) => change.kind === "noticeChanged");
    expect(applied).toMatchObject({ status: "applied" });
  });

  it("keeps the reveal waiting while the plan is checked against a reading that landed in time, however long the check takes", async () => {
    const { goal } = await newGoal({
      details: { examName: "Slow board exam", level: "basic" },
      kind: "exam",
    });

    const examDay = new Date(Date.now() + 120 * MS_PER_DAY).toISOString().slice(0, 10);

    const blueprint = await examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [{ citation, date: examDay, kind: "exam", label: "Exam day", startTime: null }],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: Number(examDay.slice(0, 4)),
      },
      name: "Slow board exam",
      structure: examStructure(["Antibody structure", "Vaccines"]),
    });

    const missed = `Describe how antibodies are built ${crypto.randomUUID().slice(0, 8)}`;
    const waits: (Date | null)[] = [];
    const landedWait = new Date(Date.now() + 60_000);

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(graphResult(graph));

    vi.mocked(checkCoverage).mockImplementation(async () => {
      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
      waits.push(plan.noticeWaitUntil);

      return taskResult(
        {
          examWeights: [],
          missing: [
            {
              area: "Immunology",
              description: "Heavy and light chains, and the part that binds the antigen.",
              estimatedLessons: 5,
              examWeight: 5,
              name: missed,
              prerequisites: [],
              reference: "Slow board exam",
              syllabusLine: "Antibody structure",
              topics: ["Antibody structure"],
            },
          ],
          placements: [],
        },
        "google/gemini-3.8-flash",
      );
    });

    researchEndsWhenAsked(async () => {
      await prisma.plan.update({
        data: { noticeWaitUntil: landedWait },
        where: { goalId: goal.id },
      });

      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(waits[0]?.getTime()).toBeGreaterThan(landedWait.getTime());

    const [plan, stored, added, proposals] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.skill.findFirstOrThrow({ where: { name: missed } }),
      prisma.planChange.count({ where: { plan: { goalId: goal.id }, status: "proposed" } }),
    ]);

    expect(planWeightsSchema.parse(plan.graph).skills.map((skill) => skill.skillId)).toContain(
      added.id,
    );

    expect(stored.targetDate?.toISOString().slice(0, 10)).toBe(examDay);
    expect(proposals).toBe(0);

    expect(plan.noticeWaitUntil).toBeNull();
    expect(plan.noticeWaitEndedAt).toBeInstanceOf(Date);
  });

  it("follows the notice even if the reveal stops waiting during the change", async () => {
    const { goal } = await newGoal({
      details: { examName: "Late board exam", level: "basic" },
      kind: "exam",
    });

    const blueprint = await examBlueprintFixture({
      name: "Late board exam",
      structure: examStructure(["Antibody structure", "Vaccines"]),
    });

    const missed = `Describe how antibodies are built ${crypto.randomUUID().slice(0, 8)}`;

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult(
        {
          examWeights: [],
          missing: [
            {
              area: "Immunology",
              description: "Heavy and light chains, and the part that binds the antigen.",
              estimatedLessons: 5,
              examWeight: 5,
              name: missed,
              prerequisites: [],
              reference: "Late board exam",
              syllabusLine: "Antibody structure",
              topics: ["Antibody structure"],
            },
          ],
          placements: [],
        },
        "google/gemini-3.8-flash",
      ),
    );

    const searchTerms = vi.mocked(generateSearchTerms).getMockImplementation();

    vi.mocked(generateSearchTerms).mockImplementation(async (input) => {
      if (input.subjects.some((subject) => subject.item.title === missed)) {
        vi.setSystemTime(Date.now() + LANDING_RAN_OUT_MS);
      }

      return searchTerms?.(input) as never;
    });

    researchEndsWhenAsked(async () => {
      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    const errors = vi.spyOn(logger, "logError");
    onTestFinished(() => errors.mockRestore());
    vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });

    try {
      await expect(
        goalContentWorkflow({ goalId: goal.id, researchId: "research-run" }),
      ).resolves.toMatchObject({ status: "built" });
    } finally {
      vi.useRealTimers();
    }

    expect(
      errors.mock.calls.filter(([message]) => String(message).includes("couldn't be reconciled")),
    ).toStrictEqual([]);

    const [plan, added, proposals] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.skill.findFirstOrThrow({ where: { name: missed } }),
      prisma.planChange.count({ where: { plan: { goalId: goal.id }, status: "proposed" } }),
    ]);

    const { skills } = planWeightsSchema.parse(plan.graph);

    expect(skills.some((skill) => skill.skillId === added.id)).toBe(true);
    expect(proposals).toBe(0);
    expect(plan.noticeWaitUntil).toBeNull();
  });

  it("follows the exam day a reading that lands in time moves, without asking, when nothing else changes", async () => {
    const [planned, moved] = [inDays(120), inDays(127)];

    const blueprint = await examBlueprintFixture({
      edition: examDayEdition(planned),
      name: "Moved board exam",
      structure: examStructure(["Antibody structure", "Vaccines"]),
    });

    const { goal } = await newGoal({
      details: { examName: "Moved board exam", level: "basic" },
      examBlueprintId: blueprint.id,
      kind: "exam",
    });

    researchEndsWhenAsked(async () => {
      await prisma.examBlueprint.update({
        data: { edition: examDayEdition(moved), examDate: new Date(`${moved}T00:00:00.000Z`) },
        where: { id: blueprint.id },
      });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    const [stored, plan, proposals] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.planChange.count({ where: { plan: { goalId: goal.id }, status: "proposed" } }),
    ]);

    expect(stored.targetDate?.toISOString().slice(0, 10)).toBe(moved);
    expect(proposals).toBe(0);
    expect(plan.noticeWaitUntil).toBeNull();
  });

  it("keeps the plan usable and records the failure when a reading can't be reconciled", async () => {
    const { goal } = await newGoal({
      details: { examName: "Unreconciled board exam", level: "basic" },
      kind: "exam",
    });

    const blueprint = await examBlueprintFixture({
      edition: examDayEdition(inDays(120)),
      name: "Unreconciled board exam",
      structure: examStructure(["Antibody structure", "Vaccines"]),
    });

    researchEndsWhenAsked(async () => {
      await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });
    });

    vi.mocked(checkCoverage).mockRejectedValue(new Error("Provider unavailable"));
    const error = vi.spyOn(logger, "logError");

    try {
      await expect(
        goalContentWorkflow({ goalId: goal.id, researchId: "research-run" }),
      ).resolves.toMatchObject({ status: "built" });

      expect(error).toHaveBeenCalledWith(
        "[goalContentWorkflow] Research's reading couldn't be reconciled with the plan:",
        { error: "Provider unavailable", goalId: goal.id, researchId: "research-run" },
      );
    } finally {
      error.mockRestore();
    }

    expect(checkCoverage).toHaveBeenCalledWith(expect.anything());

    const [plan, lessons] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.planItem.count({ where: { kind: "lesson", plan: { goalId: goal.id } } }),
    ]);

    expect(lessons).toBeGreaterThan(0);
    expect(plan.noticeWaitUntil).toBeNull();

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Generation Failed",
        properties: { content_kind: "curriculum", model: null, task: "research-reconcile" },
      }),
    );
  });

  it("applies a restarted reading to the stored plan", async () => {
    const { goal } = await newGoal({
      details: { examName: "Restarted board exam", level: "basic" },
      kind: "exam",
    });

    const blueprint = await examBlueprintFixture({
      name: "Restarted board exam",
      structure: examStructure(["Antibody structure", "Vaccines"]),
    });

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(graphResult(graph));
    await goalContentWorkflow({ goalId: goal.id });

    const missed = `Describe how antibodies are built ${crypto.randomUUID().slice(0, 8)}`;

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult(
        {
          examWeights: [],
          missing: [
            {
              area: "Immunology",
              description: "Heavy and light chains, and the part that binds the antigen.",
              estimatedLessons: 5,
              examWeight: 5,
              name: missed,
              prerequisites: [],
              reference: "Restarted board exam",
              syllabusLine: "Antibody structure",
              topics: ["Antibody structure"],
            },
          ],
          placements: [],
        },
        "google/gemini-3.8-flash",
      ),
    );

    await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });

    vi.mocked(getRun).mockImplementation(
      () =>
        ({
          createdAt: Promise.resolve(new Date()),
          exists: Promise.resolve(true),
          status: Promise.resolve("completed"),
        }) as never,
    );

    await goalContentWorkflow({ goalId: goal.id, researchId: "restarted-research" });

    const [plan, added, changes] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.skill.findFirstOrThrow({ where: { name: missed } }),
      prisma.planChange.findMany({ where: { plan: { goalId: goal.id } } }),
    ]);

    expect(planWeightsSchema.parse(plan.graph).skills.map((skill) => skill.skillId)).toContain(
      added.id,
    );

    expect(planPlacesSchema.parse(plan.graph).skills).toStrictEqual([
      { area: "Immunology", topics: ["Antibody structure"] },
      { area: "Immunology", topics: ["Vaccines"] },
    ]);

    expect(changes).toMatchObject([
      { kind: "noticeChanged", payload: { source: "notice" }, status: "applied" },
    ]);
  });

  it("keeps waiting, less often, for research that reads a slow notice, then plans to its exam day", async () => {
    const { goal } = await newGoal({ details: { examName: "Slow board exam" }, kind: "exam" });
    const examDay = new Date(Date.now() + 90 * MS_PER_DAY).toISOString().slice(0, 10);

    const blueprint = await examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [{ citation, date: examDay, kind: "exam", label: "Exam day", startTime: null }],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: Number(examDay.slice(0, 4)),
      },
      name: "Slow board exam",
      structure: examStructure(["Vaccines"]),
    });

    vi.mocked(generateWholeSkillGraph).mockResolvedValue(graphResult(graph));

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({ examWeights: [], missing: [], placements: [] }, "google/gemini-3.8-flash"),
    );

    const usualPolls = 100;
    const polls = { count: 0 };

    vi.mocked(getRun).mockImplementation(() => {
      polls.count += 1;

      const status =
        polls.count <= usualPolls + 2
          ? Promise.resolve("running")
          : prisma.goal
              .update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } })
              .then(() => "completed");

      return { exists: Promise.resolve(true), status } as never;
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(vi.mocked(sleep)).toHaveBeenCalledWith("30s");

    const stored = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
    expect(stored.targetDate?.toISOString().slice(0, 10)).toBe(examDay);
  });

  it("builds an exam's graph at once from its last edition, then checks the plan against the new notice research reads", async () => {
    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() - 30 * MS_PER_DAY),
      name: "Immunology board exam",
      structure: examStructure(["Vaccines"]),
    });

    const { goal } = await newGoal({ examBlueprintId: blueprint.id, kind: "exam" });
    const order: string[] = [];

    vi.mocked(generateWholeSkillGraph).mockImplementation(async () => {
      order.push("graph");
      return graphResult(withTopic({ graph, topic: "Vaccines" }));
    });

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({ examWeights: [], missing: [], placements: [] }, "google/gemini-3.8-flash"),
    );

    researchEndsWhenAsked(async () => {
      order.push("research ended");

      await prisma.examBlueprint.update({
        data: { structure: examStructure(["Vaccines", "Allergies"]) },
        where: { id: blueprint.id },
      });
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(order).toStrictEqual(["graph", "research ended"]);

    expect(
      vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].examBlueprint?.subjects,
    ).toMatchObject([{ name: "Immunology", topics: ["Vaccines"], weight: 1 }]);

    expect(getStreamedEvents().some((event) => event.step === "readExamNotice")).toBe(false);

    expect(checkCoverage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        references: [
          expect.objectContaining({
            text: expect.stringContaining("S1.1 Vaccines\n  S1.2 Allergies"),
          }),
        ],
      }),
    );
  });

  it("records a timed-out country question in the answer gate so a later answer can restart it", async () => {
    const { goal } = await newGoal({
      details: {
        answered: ["purpose", "level"],
        countryDependent: true,
        level: "basic",
        onboardingId: crypto.randomUUID(),
        purpose: "deep",
      },
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).rejects.toThrow(
      "Choose the content country",
    );

    expect(generateWarmUpCards).not.toHaveBeenCalled();
    expect(generateWholeSkillGraph).not.toHaveBeenCalled();

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      curriculumQuestions: ["contentCountry"],
    });
  });

  it("waits for the country before either a warm-up or a skill graph is written", async () => {
    const details = {
      answered: ["purpose", "level"],
      countryDependent: true,
      level: "basic",
      onboardingId: crypto.randomUUID(),
      purpose: "deep",
    };

    const { goal } = await newGoal({ details });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      expect(generateWarmUpCards).not.toHaveBeenCalled();
      expect(generateWholeSkillGraph).not.toHaveBeenCalled();

      await prisma.goal.update({
        data: {
          contentCountry: "PT",
          details: { ...details, answered: [...details.answered, "contentCountry"] },
        },
        where: { id: goal.id },
      });
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    expect(generateWholeSkillGraph).toHaveBeenCalledWith(
      expect.objectContaining({ context: "Content country: PT" }),
    );
  });

  it("decides who the curriculum is for while the learner is still answering, and waits for the answers that shape the graph before building it", async () => {
    const onboardingId = crypto.randomUUID();

    const { goal } = await newGoal({
      details: { answered: [], onboardingId, subject: "Vaccines" },
    });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      expect(classifyGoalSpecificity).toHaveBeenCalledOnce();
      expect(generateWholeSkillGraph).not.toHaveBeenCalled();

      await prisma.goal.update({
        data: {
          details: {
            answered: ["purpose", "level"],
            level: "basic",
            onboardingId,
            purpose: "deep",
            subject: "Vaccines",
          },
        },
        where: { id: goal.id },
      });
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "built",
    });

    expect(vi.mocked(sleep)).toHaveBeenCalledWith("3s");
    expect(classifyGoalSpecificity).toHaveBeenCalledOnce();

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0]).toMatchObject({
      ownLevel: "basic",
      purpose: "deep",
    });
  });

  it("never rebuilds a goal whose plan exists", async () => {
    const { goal } = await newGoal();
    const subjectKey = crypto.randomUUID();

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: `Arithmetic ${subjectKey}` }),
    );

    await prisma.plan.update({
      data: {
        graph: {
          phases: [{ milestone: null, name: "Phase" }],
          skills: [
            {
              area: null,
              lessons: 1,
              name: "Skill",
              phase: 0,
              skillId: crypto.randomUUID(),
              weight: null,
            },
          ],
        },
      },
      where: { goalId: goal.id },
    });

    await prisma.plan.update({
      data: { placementPreparedAt: new Date() },
      where: { goalId: goal.id },
    });

    await expect(goalContentWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    expect(generateWarmUpCards).not.toHaveBeenCalled();

    await expect(
      prisma.warmUp.count({ where: { identityKey: { endsWith: subjectKey } } }),
    ).resolves.toBe(0);

    expect(getStreamedEvents().some(({ step }) => step === "warmUpReady")).toBe(false);
  });

  it("does not generate essay prompts from an exam name alone", async () => {
    const blueprint = await examBlueprintFixture({
      identityKey: `ap-biology-${crypto.randomUUID()}`,
      name: "AP Biology",
    });

    const { goal } = await newGoal({ examBlueprintId: blueprint.id, kind: "exam" });

    await goalContentWorkflow({ goalId: goal.id });

    expect(vi.mocked(generateItems).mock.calls.some(([params]) => params.format === "essay")).toBe(
      false,
    );

    await expect(
      prisma.item.count({ where: { examBlueprintId: blueprint.id, format: "essay" } }),
    ).resolves.toBe(0);
  });

  it("writes question sets for an exam goal's first areas in the background, never for a guest", async () => {
    const blueprint = await examBlueprintFixture({ name: "Immunology board exam" });

    const [{ goal }, guest] = await Promise.all([
      newGoal({ examBlueprintId: blueprint.id, kind: "exam" }),
      newGoal({ examBlueprintId: blueprint.id, kind: "exam" }),
    ]);

    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.user.id } });
    await goalContentWorkflow({ goalId: guest.goal.id });
    expect(writeItemSet).not.toHaveBeenCalled();

    await goalContentWorkflow({ goalId: goal.id });

    const calls = vi.mocked(writeItemSet).mock.calls.map(([params]) => params);
    expect(calls.length).toBeGreaterThan(0);

    expect(calls[0]).toMatchObject({
      examFormat: expect.objectContaining({ name: "Immunology board exam" }),
      serviceTier: "flex",
    });

    expect(calls.every((params) => params.skills.length >= 2)).toBe(true);
  });

  it("stores a question set's questions only where the solve, reading its passage, reaches the key", async () => {
    const blueprint = await examBlueprintFixture({ name: "Immunology board exam" });
    const { goal } = await newGoal({ examBlueprintId: blueprint.id, kind: "exam" });

    const passage = [
      "Vaccines train the immune system by showing it a harmless piece of a pathogen, such as a",
      "protein from its surface. Memory cells formed after the first dose let the body respond",
      "faster when it meets the real pathogen later. Some vaccines need a booster because the",
      "memory fades over the years, while others protect for life after a single course. Herd",
      "immunity appears when enough people are protected that the pathogen cannot spread easily,",
      "which shields newborns and people whose immune systems cannot respond to a vaccine. Public",
      "health teams track coverage in each district so they can see where outbreaks may return.",
    ].join(" ");

    const questions = [
      setChoice("What do memory cells do?", "let the body respond faster", [
        "Speed up the response",
        "Block every infection",
        "Replace boosters",
      ]),
      setChoice("How long do vaccines protect?", "others protect for life", [
        "For life, every one",
        "It depends on the vaccine",
        "Never past a year",
      ]),
      setChoice("Whom does herd immunity shield?", "which shields newborns", [
        "Newborns",
        "Only vaccinated adults",
        "Health workers alone",
      ]),
    ];

    const [rightKey, wrongKey] = questions;

    const written: WrittenItemSet = {
      kind: "text",
      questions,
      text: passage,
      title: "How vaccines remember",
      visual: null,
    };

    vi.mocked(writeItemSet).mockImplementation(async () => taskResult(written) as never);

    vi.mocked(solveItems).mockImplementation(async ({ items }) =>
      taskResult({
        solutions: items.map((item) =>
          item.format === "multipleChoice" && item.question === wrongKey?.question
            ? { format: "multipleChoice" as const, picks: [1], work: "Only some protect for life." }
            : solveAsKeyed(item),
        ),
      }),
    );

    onTestFinished(() => {
      vi.mocked(writeItemSet).mockReset();
      vi.mocked(solveItems).mockReset().mockImplementation(solveLikeTheKeys);
    });

    await goalContentWorkflow({ goalId: goal.id });

    expect(solveItems).toHaveBeenCalledWith(
      expect.objectContaining({ stimulus: `How vaccines remember\n\n${passage}` }),
    );

    const sets = await prisma.itemSet.findMany({
      include: { items: true },
      where: { examBlueprintId: blueprint.id },
    });

    expect(sets.length).toBeGreaterThan(0);

    const stored = sets.flatMap((set) =>
      set.items.map((item) => (item.content as { question?: string }).question),
    );

    expect(stored).not.toContain(wrongKey?.question);
    expect(stored).toContain(rightKey?.question);
  });

  it("writes a learn goal's graph once research decides it's no product, and only its coverage check waits for research's end", async () => {
    const { goal, user } = await newGoal({
      details: { level: "none", purpose: "deep" },
      productCheckedAt: new Date(),
    });

    const events: string[] = [];
    const { promise: graphWritten, resolve: markGraphWritten } = Promise.withResolvers<boolean>();

    const syllabus = await sourceFixture({
      extractedText: "1. Antigens 2. Adaptive immunity 3. Vaccine trials",
      title: "Immunology course syllabus",
    });

    vi.mocked(generateWholeSkillGraph).mockImplementation(async () => {
      events.push("graph");
      markGraphWritten(true);
      return graphResult(graph);
    });

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({ examWeights: [], missing: [], placements: [] }, "google/gemini-3.8-flash"),
    );

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as never);

    vi.mocked(sleep).mockImplementationOnce(async () => {
      await Promise.race([graphWritten, setTimeout(RESEARCH_LIMIT_MS)]);
      events.push("research ended");

      await learnerSourceFixture({
        goalId: goal.id,
        origin: "research",
        sourceId: syllabus.id,
        userId: user.id,
      });

      vi.mocked(getRun).mockReturnValue({
        exists: Promise.resolve(true),
        status: Promise.resolve("completed"),
      } as never);
    });

    await goalContentWorkflow({ goalId: goal.id, researchId: "research-run" });

    expect(events).toStrictEqual(["graph", "research ended"]);
    expect(vi.mocked(sleep)).toHaveBeenCalledWith("3s");

    expect(generateWholeSkillGraph).toHaveBeenCalledWith(
      expect.objectContaining({ courseLevel: "beginner" }),
    );

    expect(checkCoverage).toHaveBeenCalledWith(
      expect.objectContaining({
        courseLevel: "beginner",
        references: [
          {
            text: "1. Antigens 2. Adaptive immunity 3. Vaccine trials",
            title: "Immunology course syllabus",
          },
        ],
      }),
    );
  });

  it("gives a rebuilt goal whose deck was cleared a deck for its new subject, once its plan is saved", async () => {
    const { goal } = await newGoal({ kind: "exam" });
    const oldSubject = `Arithmetic ${crypto.randomUUID()}`;
    const newSubject = `Physics ${crypto.randomUUID()}`;

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: oldSubject }),
    );

    vi.mocked(generateWarmUpCards).mockResolvedValue(taskResult({ cards: warmUpCards }));
    await goalContentWorkflow({ goalId: goal.id });
    const { warmUpId: oldDeckId } = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    // A write such as a paper repair clears the deck before owing the rebuild.
    await prisma.goal.update({ data: { warmUpId: null }, where: { id: goal.id } });

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: newSubject }),
    );

    vi.mocked(generateWarmUpCards).mockClear();
    const createPlan = planSteps.createGoalPlanStep;

    // The rebuild's own plan save clears the deck when the plan's main course changes.
    const creation = vi.spyOn(planSteps, "createGoalPlanStep").mockImplementation(async (input) => {
      const tasks = await createPlan(input);
      await prisma.goal.update({ data: { warmUpId: null }, where: { id: goal.id } });
      return tasks;
    });

    try {
      await goalContentWorkflow({ goalId: goal.id, rebuild: true });
    } finally {
      creation.mockRestore();
    }

    const { warmUpId } = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(generateWarmUpCards).toHaveBeenCalledOnce();
    expect(vi.mocked(generateWarmUpCards).mock.calls[0]?.[0].goal).toBe(newSubject);
    expect(warmUpId).not.toBe(oldDeckId);

    await expect(readWarmUpState(warmUpId)).resolves.toStrictEqual({
      id: warmUpId,
      status: "ready",
    });

    expect(getStreamedEvents().findLast(({ step }) => step === "warmUpReady")).toStrictEqual({
      entityId: goal.id,
      status: "completed",
      step: "warmUpReady",
      warmUpId,
    });
  });

  it("gives a built goal its deck on a run of its own, and writes none once one is linked", async () => {
    const { goal, user } = await newGoal();

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: `Arithmetic ${crypto.randomUUID()}` }),
    );

    vi.mocked(generateWarmUpCards).mockRejectedValueOnce(new Error("Writer unavailable"));
    await goalContentWorkflow({ goalId: goal.id });

    await expect(
      prisma.goal
        .findUniqueOrThrow({ where: { id: goal.id } })
        .then(({ warmUpId }) => readWarmUpState(warmUpId)),
    ).resolves.toBeNull();

    // The first build's deck failed under another key, so this run writes the new subject's.
    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: `Physics ${crypto.randomUUID()}` }),
    );

    vi.mocked(generateWarmUpCards)
      .mockReset()
      .mockResolvedValue(taskResult({ cards: warmUpCards }));

    const task = {
      id: crypto.randomUUID(),
      input: { goalId: goal.id },
      key: goal.id,
      kind: "prepareGoalWarmUp" as const,
      revision: 0,
      userId: user.id,
    };

    await backgroundTaskWorkflow(task);
    const { warmUpId } = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    await expect(readWarmUpState(warmUpId)).resolves.toStrictEqual({
      id: warmUpId,
      status: "ready",
    });

    expect(generateWarmUpCards).toHaveBeenCalledOnce();

    await backgroundTaskWorkflow(task);
    expect(generateWarmUpCards).toHaveBeenCalledOnce();

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      warmUpId,
    });
  });

  it("rebuilds the uploaded notice without writing lessons ahead or placement's general questions again", async () => {
    const { goal } = await newGoal({ kind: "exam" });

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ ...recordedSpecificity, generalGoal: `Arithmetic ${crypto.randomUUID()}` }),
    );

    vi.mocked(generateWarmUpCards).mockResolvedValue(taskResult({ cards: warmUpCards }));
    await goalContentWorkflow({ goalId: goal.id });
    const stored = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
    expect(stored.warmUpId).toBeTruthy();
    const readyEvents = getStreamedEvents().filter(({ step }) => step === "warmUpReady");

    const blueprint = await examBlueprintFixture({ name: "Immunology board exam" });

    await prisma.goal.update({ data: { examBlueprintId: blueprint.id }, where: { id: goal.id } });

    vi.mocked(generateWholeSkillGraph).mockClear();
    vi.mocked(generateWarmUpCards).mockClear();
    vi.mocked(generateItems).mockClear();
    vi.mocked(generatePlacementItems).mockClear();
    getStartMock().mockClear();

    await expect(goalContentWorkflow({ goalId: goal.id, rebuild: true })).resolves.toStrictEqual({
      goalId: goal.id,
      speculativeLessonIds: [],
      status: "built",
    });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0]).toMatchObject({
      examBlueprint: expect.objectContaining({ name: "Immunology board exam" }),
    });

    expect(generateWarmUpCards).not.toHaveBeenCalled();
    expect(checkWarmUpCards).toHaveBeenCalledOnce();

    expect(getStreamedEvents().filter(({ step }) => step === "warmUpReady")).toStrictEqual([
      ...readyEvents,
      { entityId: goal.id, status: "completed", step: "warmUpReady", warmUpId: stored.warmUpId },
    ]);

    expect(generateItems).not.toHaveBeenCalled();

    expect(generatePlacementItems).not.toHaveBeenCalled();

    expect(getStartMock().mock.calls.some(([workflow]) => workflow === lessonContentWorkflow)).toBe(
      false,
    );
  });

  it("writes practice set in a work learner's field for the first phase, next to placement", async () => {
    const { goal } = await newGoal({
      details: { level: "none", purpose: "work", role: "ICU nurse", tasks: "Shift reports" },
    });

    vi.mocked(classifyWorkField).mockResolvedValue(taskResult({ field: "nursing" as const }));

    vi.mocked(generateItems).mockImplementation(async (params) => placementItemsFor(params));

    await goalContentWorkflow({ goalId: goal.id });

    expect(classifyWorkField).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: "work", role: "ICU nurse", tasks: "Shift reports" }),
    );

    const fieldCalls = vi
      .mocked(generateItems)
      .mock.calls.filter(([params]) => params.field === "nursing");

    const firstPhase = graph.skills.filter((skill) => skill.phase === graph.skills[0]?.phase);
    expect(fieldCalls).toHaveLength(Math.min(firstPhase.length, 8));

    const [stored, plan] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ]);

    const { skills } = plan.graph as { skills: { skillId: string }[] };

    const fieldItems = await prisma.item.count({
      where: { field: "nursing", skillId: { in: skills.map((skill) => skill.skillId) } },
    });

    expect(stored.details).toMatchObject({ field: "nursing", role: "ICU nurse" });
    expect(fieldItems).toBe(fieldCalls.length);
  });

  it("copies real questions from an exam's past papers when the organizer allows it", async () => {
    const paperText =
      "QUESTÃO 91\nUma vacina protege 90 de 100 pessoas.\nQual é a eficácia?\nA 90%\nB 10%";

    const paper = await sourceFixture({
      extractedText: paperText,
      publisher: "Inep",
      title: "Enem 2023",
      url: `https://download.inep.gov.br/${crypto.randomUUID()}.pdf`,
    });

    const blueprint = await examBlueprintFixture({
      name: "Enem",
      structure: {
        formats: [
          {
            citation: { passage: "Duas alternativas.", sourceId: paper.id },
            description: "Múltipla escolha",
            kind: "multipleChoice",
            options: 2,
          },
        ],
        mock: null,
        rules: [],
        subjects: [],
      },
      topicFrequency: [
        {
          appearances: 1,
          basis: "1 de 45",
          citation: { passage: "Vacinas.", sourceId: paper.id },
          level: "high",
          subject: "Biologia",
          topic: "Vacinas",
        },
      ],
    });

    const { goal } = await newGoal({ examBlueprintId: blueprint.id, kind: "exam" });

    vi.mocked(extractPastQuestions).mockResolvedValue(
      taskResult(
        {
          questions: [
            {
              citation: "Enem 2023, questão 91",
              item: {
                context: "Uma vacina protege 90 de 100 pessoas.",
                difficulty: "easy" as const,
                fixedOrder: false,
                format: "multipleChoice" as const,
                image: null,
                options: [
                  { isCorrect: true, misconception: null, reason: "Certo.", text: "90%" },
                  {
                    isCorrect: false,
                    misconception: "Confunde com quem não fica protegido",
                    reason: "Errado.",
                    text: "10%",
                  },
                ],
                question: "Qual é a eficácia?",
                visual: null,
              },
              number: "91",
              skill: 1,
            },
          ],
        },
        "google/gemini-3.8-flash",
      ),
    );

    await withCommittedPlanBeforePlacement(() => goalContentWorkflow({ goalId: goal.id }));

    expect(extractPastQuestions).toHaveBeenCalledWith(
      expect.objectContaining({ exam: "Enem", paper: { text: paperText, title: "Enem 2023" } }),
    );

    await expect(
      prisma.item.findMany({ where: { examBlueprintId: blueprint.id, sourceId: paper.id } }),
    ).resolves.toStrictEqual([
      expect.objectContaining({ sourceCitation: "Enem 2023, questão 91" }),
    ]);
  });

  it("leaves a goal still being built to its first run", async () => {
    const { goal } = await newGoal();

    await expect(goalContentWorkflow({ goalId: goal.id, rebuild: true })).resolves.toMatchObject({
      status: "ready",
    });

    expect(generateWholeSkillGraph).not.toHaveBeenCalled();
  });
});
