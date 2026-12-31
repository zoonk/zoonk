import { gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { writeWritingPrompt } from "@zoonk/ai/tasks/items/write-writing-prompt";
import { type Filter, type Skill, db, eq, foundRow, matching, tables } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { recordLearnerAnswer } from "../../learner/_test-utils/record-answer";
import { readBlueprintContent } from "../../library/exams/save-exam-blueprint";
import { loadPlanAtToken } from "../../plans/_utils/plan-token";
import { applyPlanOperations } from "../../plans/path/plan-operations";
import { type PlanGraph, parsePlanGraph } from "../../plans/path/plan-state";
import { finishStudyBlock } from "../../sessions/finish-study-block";
import { getPathSyllabusView } from "../../view-models/syllabus/get-syllabus-view";
import { CGU } from "../mocks/_test-utils/cgu-written";
import { writingPromptRunFixture } from "./_test-utils/writing-prompt-run";
import { getWritingAttemptId } from "./_utils/writing-attempt-id";
import { createWritingBlock } from "./create-writing-block";
import { getEssay } from "./get-essay";
import { getWritingAttempt } from "./get-writing-attempt";
import { saveWritingDraft } from "./save-writing-draft";
import { startWriting } from "./start-writing";
import { submitEssay } from "./submit-essay";

// Stub the two model boundaries and run the planner, prompt bank, admissions and recorder on PostgreSQL.
vi.mock("@zoonk/ai/tasks/grading/grade-essay", () => ({ gradeWritingEvidence: vi.fn() }));
vi.mock("@zoonk/ai/tasks/items/write-writing-prompt", () => ({ writeWritingPrompt: vi.fn() }));

const NOW = new Date("2026-09-30T12:00:00Z");
const TARGET = new Date("2026-10-28");

const TEXT =
  "An audit recommendation should address the cause of the finding. The report should explain which control failed, how the failure affected the result, and what evidence supports the proposed correction.";

async function setup(structure = CGU) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);

  const [user, blueprint, writing] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      board: "Cebraspe",
      name: "CGU",
      structure: {
        ...structure,
        subjects: structure.subjects.map((subject) =>
          subject.name === "Writing" ? { ...subject, topics: ["Government auditing"] } : subject,
        ),
      },
    }),
    skillFixture(),
  ]);

  const goal = await goalFixture({
    createdAt: NOW,
    details: { placementDeclined: true },
    examBlueprintId: blueprint.id,
    kind: "exam",
    targetDate: TARGET,
    timezone: "UTC",
    userId: user.id,
  });

  const graph = { skills: plannedSkills([{ ...writing, area: "Writing" }]) };

  const plan = await planFixture({ goalId: goal.id, graph, settings: { startDate: "2026-09-30" } });
  await planItemFixture({ kind: "lesson", planId: plan.id, skillId: writing.id, status: "done" });

  mockSession(user.id);
  return { blueprint, goal, user, writing };
}

async function openWritingDay(goalId: string) {
  const opened = await createWritingBlock({ goalId, taskKey: "short" });

  if (opened.status !== "ready") {
    throw new Error(opened.status);
  }

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({ where: { id: opened.blockId } }),
  );

  return { block, sessionId: block.sessionId };
}

const EVIDENCE = {
  awards: [{ award: 1, quote: "which control failed", row: 0 }],
  criteria: [
    { comment: "The recommendation addresses the cause.", example: null, id: "case", quote: null },
  ],
  elements: [],
  errors: [],
  limits: [],
  nextStep: null,
  zeroKind: null,
  zeroQuote: null,
};

function useModelFixtures(skillId: string) {
  vi.mocked(writeWritingPrompt, { partial: true }).mockResolvedValue(
    taskResult(
      {
        aspects: [
          {
            criterionId: "case",
            description: "Supports the recommendation",
            kind: "definitePoint",
            points: 1,
            steps: null,
          },
        ],
        assessedSkillIds: [skillId],
        context: null,
        criteria: [{ id: "case", name: "Application", points: 1 }],
        keyPoints: ["Identify the failed control"],
        question: "Explain how an audit report supports a recommendation.",
        sampleOutline: "State the recommendation, the finding and the evidence.",
        title: "Audit recommendations",
      },
      { generatedAt: NOW.toISOString() },
    ),
  );

  vi.mocked(gradeWritingEvidence, { partial: true }).mockResolvedValue({ data: EVIDENCE });
}

/** The first answer to the block's question, graded five seconds after it opened. */
async function answerQuickly(blockId: string) {
  const request = await startWriting({ blockId });

  if (request.status !== "needsPrompt") {
    throw new Error(request.status);
  }

  const { write } = await writingPromptRunFixture(request.input);
  await write();
  const started = await startWriting({ blockId });

  if (started.status !== "ready") {
    throw new Error(started.status);
  }

  vi.setSystemTime(new Date(NOW.getTime() + 5000));

  await expect(
    submitEssay({
      blockId,
      input: { admissionId: started.admissionId, durationMs: 5000, text: TEXT, timeZone: "UTC" },
    }),
  ).resolves.toMatchObject({ status: "writingGraded" });
}

describe("CGU written exam preparation", () => {
  it("keeps the next 30-line answer at its share of the exam after a five-second draft", async () => {
    const { goal, writing } = await setup();
    useModelFixtures(writing.id);
    const { block } = await openWritingDay(goal.id);
    await answerQuickly(block.id);

    await expect(
      finishStudyBlock({
        blockId: block.id,
        input: { timeZone: "UTC" },
        sessionId: block.sessionId,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    const next = await openWritingDay(goal.id);

    expect(next.block).toMatchObject({
      estimatedMinutes: 70,
      payload: { writingPacing: "estimated" },
    });
  });

  it("measures the written test by its graded answers, also once the learner asks for lessons on it", async () => {
    const [{ goal, writing }, control, asked] = await Promise.all([
      setup(),
      skillFixture(),
      skillFixture(),
    ]);

    useModelFixtures(writing.id);

    const save = (graph: PlanGraph) =>
      db.update(tables.plans).set({ graph }).where(eq(tables.plans.goalId, goal.id));

    const [taught, written] = plannedSkills([
      { ...control, area: "Control" },
      { ...writing, area: "Writing" },
    ]);

    await save(parsePlanGraph({ skills: [taught, { ...written, outcome: true }] }));

    const askForLessons = async ({ id, name }: Skill) => {
      const { state, today } = foundRow(await loadPlanAtToken(goal.id));

      const added = applyPlanOperations({
        goalKind: "exam",
        operations: [
          {
            kind: "addSkills",
            skills: [{ area: "Writing", beforeSkillId: null, lessons: 3, name, skillId: id }],
          },
        ],
        state,
        today,
      });

      if ("error" in added) {
        throw new Error(added.error);
      }

      await save(added.state.graph);
    };

    const readReadiness = async () => {
      const view = await getPathSyllabusView({ goalId: goal.id });

      return "syllabus" in view
        ? view.syllabus?.subjects.find(({ name }) => name === "Writing")?.preparation
        : null;
    };

    const { block } = await openWritingDay(goal.id);
    await answerQuickly(block.id);
    const readiness = await readReadiness();

    expect(readiness).toBeGreaterThan(0);

    // A topic of the test the plan already named, then one it didn't.
    await askForLessons(writing);

    await expect(readReadiness()).resolves.toBe(readiness);

    await askForLessons(asked);

    await expect(readReadiness()).resolves.toBe(readiness);
  });

  it("keeps the issued CGU basis, credits only written evidence, and grades a completed block's rewrite once", async () => {
    const { blueprint, goal, user, writing } = await setup();
    useModelFixtures(writing.id);

    const { block, sessionId } = await openWritingDay(goal.id);
    const request = await startWriting({ blockId: block.id });

    expect(request).toMatchObject({ input: { taskKey: "short" }, status: "needsPrompt" });

    if (request.status !== "needsPrompt") {
      throw new Error("Expected the empty bank to need a prompt");
    }

    const { itemId, write } = await writingPromptRunFixture(request.input);
    await write();

    expect(writeWritingPrompt).toHaveBeenLastCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          board: "Cebraspe",
          choices: [],
          exam: "CGU",
          subject: { name: "Writing", topics: ["Government auditing"] },
        }),
      }),
    );

    const started = await startWriting({ blockId: block.id });

    if (started.status !== "ready") {
      throw new Error(started.status);
    }

    await expect(startWriting({ blockId: block.id })).resolves.toStrictEqual(started);

    await expect(
      db.$count(tables.writingAdmissions, eq(tables.writingAdmissions.userId, user.id)),
    ).resolves.toBe(1);

    const shortTask = { distinctLines: true, lines: 30, number: 1, points: 30, total: 2 };

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: {
        admissionId: started.admissionId,
        draft: null,
        goalId: goal.id,
        writingTask: shortTask,
      },
      status: "ready",
    });

    await expect(
      saveWritingDraft({
        blockId: block.id,
        input: { admissionId: started.admissionId, revision: 0, text: "" },
      }),
    ).resolves.toMatchObject({ draft: { revision: 1, text: "" }, status: "ready" });

    await expect(
      saveWritingDraft({
        blockId: block.id,
        input: { admissionId: started.admissionId, revision: 1, text: TEXT },
      }),
    ).resolves.toMatchObject({ draft: { revision: 2, text: TEXT }, status: "ready" });

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: {
        admissionId: started.admissionId,
        draft: { admissionId: started.admissionId, revision: 2, text: TEXT },
        writing: {
          lines: 30,
          partMinimum: { max: 100, minimum: { unit: "points", value: 50 } },
          points: 30,
        },
      },
      status: "ready",
    });

    const objective = await itemFixture({ content: choiceItemContent(), skillId: writing.id });

    await recordLearnerAnswer({
      answer: { selectedIndex: 0 },
      graded: { durationMs: 1000, isCorrect: true, score: 1 },
      itemId: objective.id,
      language: goal.language,
      purpose: "learning",
      skillId: writing.id,
      timeZone: "UTC",
      userId: user.id,
    });

    const skillRow = { skillId: writing.id, userId: user.id } satisfies Filter<"learnerSkills">;

    await expect(db.query.learnerSkills.findFirst({ where: skillRow })).resolves.toBeUndefined();

    const withoutShort = readBlueprintContent(blueprint).structure;
    const written = withoutShort.mock?.sections.find(({ kind }) => kind === "written");

    if (!written?.tasks) {
      throw new Error("Expected written tasks");
    }

    written.tasks = written.tasks.filter(({ key }) => key !== "short");

    await db
      .update(tables.examBlueprints)
      .set({ structure: withoutShort })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    vi.setSystemTime(new Date(NOW.getTime() + 2 * MS_PER_DAY));

    const continuedEssay = await getEssay({ blockId: block.id });

    expect(continuedEssay).toMatchObject({
      essay: { draft: { revision: 2, text: TEXT }, writing: { lines: 30, points: 30 } },
      status: "ready",
    });

    expect(continuedEssay).not.toHaveProperty("essay.writingTask");

    const structure = structuredClone(CGU);
    const task = structure.mock?.sections.find(({ kind }) => kind === "written")?.tasks?.[0];

    if (!task) {
      throw new Error("Expected the CGU short task");
    }

    const part = structure.mock?.scoring.parts?.find(({ name }) => name === "Written test");

    if (part) {
      part.minimum = { unit: "points", value: 60 };
    }

    task.lines = 1;
    task.points = 12;

    await db
      .update(tables.examBlueprints)
      .set({ structure })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    const text = [
      TEXT,
      ...Array.from({ length: 19 }, () => "The finding supports this recommendation."),
    ].join("\n");

    const input = { admissionId: started.admissionId, durationMs: 1000, text, timeZone: "UTC" };

    await expect(submitEssay({ blockId: block.id, input })).resolves.toMatchObject({
      draft: {
        grade: {
          criteria: [{ id: "case", level: "complete" }],
          estimatedLines: 22,
          ignoredFrom: null,
          kind: "levels",
        },
      },
      status: "writingGraded",
    });

    const first = foundRow(
      await db.query.attempts.findFirst({ where: { itemId, userId: user.id } }),
    );

    expect(first).toMatchObject({ cause: null, evidence: null });
    expect(first.score).toBeNull();
    expect(first.answer).toMatchObject({ conditions: { estimatedLines: 22 } });

    const currentTask = { ...shortTask, lines: 1, points: 12 };

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: {
        admissionId: started.admissionId,
        draft: null,
        drafts: [{ attemptId: first.id, writingTask: currentTask }],
        writingTask: currentTask,
      },
      status: "ready",
    });

    await expect(getPathSyllabusView({ goalId: goal.id })).resolves.toMatchObject({
      syllabus: {
        writtenPractice: {
          subjects: [
            {
              answers: [{ attemptId: first.id, criteria: { complete: 1, total: 1 }, range: null }],
              decimals: 0,
              scale: "levels",
            },
          ],
        },
      },
    });

    await expect(getWritingAttempt(first.id)).resolves.toMatchObject({
      attempt: {
        admissionId: started.admissionId,
        blockId: block.id,
        goalId: goal.id,
        grade: { estimatedLines: 22 },
        question: expect.any(String),
        writing: { partMinimum: { max: 100, minimum: { unit: "points", value: 50 } } },
        writingTask: currentTask,
      },
      status: "ready",
    });

    await expect(db.query.learnerSkills.findFirst({ where: skillRow })).resolves.toMatchObject({
      state: "solid",
    });

    await expect(
      finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId }),
    ).resolves.toMatchObject({
      completion: {
        story: {
          beats: expect.arrayContaining([
            expect.objectContaining({ key: "halfMoon", kind: "milestone" }),
          ]),
        },
      },
      status: "ready",
    });

    await expect(
      finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.$count(
        tables.milestones,
        matching.milestones({ key: "halfMoon", kind: "glasses", userId: goal.userId }),
      ),
    ).resolves.toBe(1);

    const originalSession = foundRow(
      await db.query.studySessions.findFirst({ where: { id: sessionId } }),
    );

    vi.setSystemTime(new Date(NOW.getTime() + 3 * MS_PER_DAY));

    const rewrite = await startWriting({ blockId: block.id, previousAttemptId: first.id });

    if (rewrite.status !== "ready") {
      throw new Error(rewrite.status);
    }

    expect(rewrite.admissionId).not.toBe(started.admissionId);

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: { admissionId: rewrite.admissionId, draft: null, drafts: [{ attemptId: first.id }] },
      status: "ready",
    });

    const rewritten = {
      ...input,
      admissionId: rewrite.admissionId,
      text: `${TEXT} The recommendation assigns ownership.`,
    };

    await expect(
      saveWritingDraft({
        blockId: block.id,
        input: { admissionId: rewrite.admissionId, revision: 0, text: rewritten.text },
      }),
    ).resolves.toMatchObject({ draft: { revision: 1 }, status: "ready" });

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: { draft: { revision: 1, text: rewritten.text } },
    });

    vi.mocked(gradeWritingEvidence).mockRejectedValueOnce(
      new Error("Grading is temporarily unavailable"),
    );

    await expect(submitEssay({ blockId: block.id, input: rewritten })).rejects.toThrow(
      "Grading is temporarily unavailable",
    );

    const owner = "The recommendation assigns ownership.";

    vi.mocked(gradeWritingEvidence, { partial: true }).mockResolvedValueOnce({
      data: {
        ...EVIDENCE,
        awards: [{ award: 0, quote: null, row: 0 }],
        nextStep: {
          criterionId: "case",
          example: "The audit team owns the fix and reports on it monthly.",
          quote: owner,
          text: "Say who owns the fix and when they report on it.",
          title: "Name the owner",
        },
      },
    });

    const [result, concurrent] = await Promise.all([
      submitEssay({ blockId: block.id, input: rewritten }),
      submitEssay({ blockId: block.id, input: rewritten }),
    ]);

    // The walk quotes the text that was graded, so a retry sending later edits replays it unchanged.
    expect(result).toMatchObject({
      draft: {
        grade: {
          guide: { steps: [{ kind: "fix" }] },
          kind: "levels",
          nextStep: { kind: "criterion", quote: owner, title: "Name the owner" },
        },
        text: rewritten.text,
      },
      status: "writingGraded",
    });

    expect(concurrent).toStrictEqual(result);

    await expect(
      submitEssay({ blockId: block.id, input: { ...rewritten, text: "A stale duplicate." } }),
    ).resolves.toStrictEqual(result);

    // The first answer's lost response, retried with edits after its rewrite was graded, is still that answer.
    await expect(
      submitEssay({ blockId: block.id, input: { ...input, text: `${text} Edited later.` } }),
    ).resolves.toMatchObject({ draft: { attemptId: first.id, text }, status: "writingGraded" });

    expect(gradeWritingEvidence).toHaveBeenCalledTimes(3);

    await expect(
      db.$count(tables.attempts, matching.attempts({ itemId, userId: user.id })),
    ).resolves.toBe(2);

    const latestId = getWritingAttemptId({ admissionId: rewrite.admissionId, itemId });

    await expect(getPathSyllabusView({ goalId: goal.id })).resolves.toMatchObject({
      syllabus: { writtenPractice: { subjects: [{ answers: [{ attemptId: latestId }] }] } },
    });

    await expect(getWritingAttempt(latestId)).resolves.toMatchObject({
      attempt: { blockId: block.id },
    });

    await expect(getWritingAttempt(first.id)).resolves.not.toHaveProperty("attempt.blockId");

    await expect(
      db.query.studySessions.findFirst({ where: { id: sessionId } }).then(foundRow),
    ).resolves.toStrictEqual(originalSession);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(db.query.learnerSkills.findFirst({ where: skillRow })).resolves.toMatchObject({
      state: "solid",
    });

    // Rewriting that replayed answer can't join its graded rewrite, and the refusal admits nothing:
    // the block still offers its newest answer, which the learner rewrites with the edits.
    const admissions = await db.$count(
      tables.writingAdmissions,
      eq(tables.writingAdmissions.userId, user.id),
    );

    await expect(
      startWriting({ blockId: block.id, previousAttemptId: first.id }),
    ).resolves.toStrictEqual({ status: "invalidRewrite" });

    await expect(
      db.$count(tables.writingAdmissions, eq(tables.writingAdmissions.userId, user.id)),
    ).resolves.toBe(admissions);

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: {
        admissionId: rewrite.admissionId,
        draft: null,
        drafts: [{ attemptId: latestId }, { attemptId: first.id }],
      },
    });

    const next = await startWriting({ blockId: block.id, previousAttemptId: latestId });

    if (next.status !== "ready") {
      throw new Error(next.status);
    }

    const edited = { ...input, admissionId: next.admissionId, text: `${text} Edited later.` };

    await expect(submitEssay({ blockId: block.id, input: edited })).resolves.toMatchObject({
      draft: { text: edited.text },
      status: "writingGraded",
    });

    expect(gradeWritingEvidence).toHaveBeenCalledTimes(4);

    await signInLearner();

    await expect(getEssay({ blockId: block.id })).resolves.toStrictEqual({ status: "notFound" });
  });

  it("opens extra practice beside a scheduled essay for the same task, then reuses it", async () => {
    const { goal } = await setup();
    const { block: scheduled } = await openWritingDay(goal.id);
    const { extra: _extra, ...payload } = scheduled.payload as Record<string, unknown>;

    await db
      .update(tables.studySessionBlocks)
      .set({ payload: payload as object })
      .where(eq(tables.studySessionBlocks.id, scheduled.id));

    const { block: extra } = await openWritingDay(goal.id);

    expect(extra.id).not.toBe(scheduled.id);
    expect(extra.payload).toMatchObject({ extra: true });
    await expect(openWritingDay(goal.id)).resolves.toMatchObject({ block: { id: extra.id } });
  });

  it("writes a new prompt when the only unseen prompt uses superseded points", async () => {
    const { blueprint, goal, user, writing } = await setup();
    useModelFixtures(writing.id);

    const request = { count: 1, goalId: goal.id, taskKey: "short", userId: user.id };

    const stale = await writingPromptRunFixture(request);
    await stale.write();

    const structure = structuredClone(CGU);
    const task = structure.mock?.sections.find(({ kind }) => kind === "written")?.tasks?.[0];

    if (!task) {
      throw new Error("Expected the CGU short task");
    }

    task.points = 40;

    await db
      .update(tables.examBlueprints)
      .set({ structure })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    const { block } = await openWritingDay(goal.id);

    await expect(startWriting({ blockId: block.id })).resolves.toMatchObject({
      status: "needsPrompt",
    });

    const current = await writingPromptRunFixture(request);
    await current.write();

    await expect(startWriting({ blockId: block.id })).resolves.toMatchObject({ status: "ready" });

    await expect(getEssay({ blockId: block.id })).resolves.toMatchObject({
      essay: { writing: { points: 40, taskKey: "short" } },
      status: "ready",
    });

    await expect(db.query.items.findFirst({ where: { id: stale.itemId } })).resolves.toMatchObject({
      content: { writing: { points: 30 } },
      retiredAt: null,
    });
  });
});
