import { randomUUID } from "node:crypto";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { citeMaterial } from "@zoonk/ai/tasks/material/cite-material";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { asc, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { holdPlanLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { settlePublishedDraft } from "../../_test-utils/settle-published-draft";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import {
  approve,
  proposeFix,
  signInProposer,
} from "../../content-fixes/_test-utils/content-fix-steps";
import * as refresh from "../../plans/refresh-goal-path";
import { completeLessonContent } from "../generation/lesson-generation-state";
import { readLessonRepairBase } from "../lessons/_utils/lesson-repair-base";
import { readLessonMap, readSavedLessonMap } from "../lessons/lesson-map";
import { PAGE_BREAK } from "../sources/source-contract";
import { PDF_CONTENT_TYPE, PPTX_CONTENT_TYPE } from "../sources/source-limits";
import { temperatureSpec, writtenTemperatureLesson } from "./_test-utils/written-lessons";
import { citePublishedLesson } from "./cite-published-lesson";
import {
  publishFixedVersion,
  checkPublishedLesson as reviewPublished,
  redraftPublishedLesson as writePublished,
} from "./published-lesson-check";
import { setAsidePublishedLesson } from "./set-aside-published-lesson";

async function setAside(lessonId: string, version: number) {
  const repairBase = (await readLessonRepairBase({ lessonId, version })) ?? "";
  return setAsidePublishedLesson({ lessonId, repairBase, version });
}

async function checkPublishedLesson(input: Parameters<typeof reviewPublished>[0]) {
  return settlePublishedDraft(await reviewPublished(input));
}

async function redraftPublishedLesson(input: Parameters<typeof writePublished>[0]) {
  return settlePublishedDraft(await writePublished(input));
}

type ReviewIssue = Awaited<ReturnType<typeof checkLessonQuality>>["data"]["issues"][number];

function provenance(model = "openai/gpt-6-sol") {
  return {
    generatedAt: new Date().toISOString(),
    latencyMs: 1,
    model,
    promptVersion: "test-prompt",
    provider: "test",
    requestedModel: model,
    runId: randomUUID(),
    usage: {},
  };
}

function mockDraft(lesson: WrittenLesson) {
  const draftProvenance = provenance();

  vi.mocked(writeLessonDraft).mockResolvedValueOnce({
    data: lesson,
    provenance: draftProvenance,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  return draftProvenance;
}

function mockFix({ changedScreens, lesson }: { changedScreens: number[]; lesson: WrittenLesson }) {
  const fixProvenance = provenance();

  vi.mocked(fixLessonDraft).mockResolvedValueOnce({
    data: { changedScreens, lesson },
    provenance: fixProvenance,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  return fixProvenance;
}

function mockReview(issues: ReviewIssue[] = []) {
  const reviewer = provenance("anthropic/claude-sonnet-5.5");

  vi.mocked(checkLessonQuality).mockResolvedValueOnce({
    data: { issues },
    provenance: reviewer,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  return reviewer;
}

function withScreen(lesson: WrittenLesson, index: number, screen: WrittenScreen): WrittenLesson {
  return {
    ...lesson,
    screens: lesson.screens.map((current, at) => (at === index ? screen : current)),
  };
}

function explanation(text: string): WrittenScreen {
  return {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text,
    title: "Up is up",
    visual: null,
  };
}

const wrongRise: ReviewIssue = {
  fix: "Say that a rise moves up the thermometer.",
  problem: "The screen says a rise moves the mark down below zero.",
  screen: 4,
};

const writtenWrong = () =>
  withScreen(writtenTemperatureLesson(), 4, explanation("A rise moves the mark down below zero."));

const writtenRight = () =>
  withScreen(
    writtenTemperatureLesson(),
    4,
    explanation("A rise moves the mark up, even below zero."),
  );

async function publishLesson({
  lesson: written = writtenTemperatureLesson(),
  ownerId = null,
  prepare,
}: {
  lesson?: WrittenLesson;
  ownerId?: string | null;
  prepare?: (lessonId: string) => Promise<unknown>;
} = {}) {
  const workflowRunId = randomUUID();
  const skill = await skillFixture({ name: "Add a rise to a temperature below zero" });

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    spec: temperatureSpec(),
    specStatus: "completed",
    ...(ownerId ? { ownerId, visibility: "private" as const } : {}),
  });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    prepare?.(lesson.id),
  ]);

  const draft = mockDraft(written);
  const firstReviewer = mockReview();
  const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

  if (result.status !== "published") {
    throw new Error(`The test lesson wasn't published: ${result.status}`);
  }

  await completeLessonContent({ lessonId: lesson.id, workflowRunId });

  vi.mocked(checkLessonQuality).mockClear();
  return { draft, firstReviewer, lesson, plan: result.check };
}

function listSteps(lessonId: string) {
  return db.query.steps.findMany({
    orderBy: (row) => [asc(row.version), asc(row.position)],
    where: { lessonId },
  });
}

describe(checkPublishedLesson, () => {
  it("keeps the live version when the whole fix is unchanged", async () => {
    const written = writtenRight();
    const { lesson, plan } = await publishLesson({ lesson: written });
    mockReview([wrongRise]);
    mockFix({ changedScreens: [], lesson: structuredClone(written) });

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "passed" });

    expect(checkLessonQuality).toHaveBeenCalledOnce();
    expect(citeMaterial).not.toHaveBeenCalled();

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => step.version === 1 && !step.staged)).toBe(true);
  });

  it("stages a checked replacement when a reviewed practice still fails after repair", async () => {
    const { lesson, plan } = await publishLesson();
    const original = writtenTemperatureLesson();
    const check = original.screens[7];

    if (check?.kind !== "check") {
      throw new Error("The application must be a check");
    }

    mockReview([{ ...wrongRise, screen: 5 }]);

    mockFix({
      changedScreens: [5],
      lesson: withScreen(original, 5, { content: "{}", kind: "activity", template: "numberLine" }),
    });

    mockReview();

    mockFix({
      changedScreens: [5],
      lesson: withScreen(original, 5, {
        ...check,
        question: "Where does the dot stop after the rise?",
      }),
    });

    mockReview();

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "republished" });

    const steps = await listSteps(lesson.id);

    expect(steps.filter((step) => step.position === 5)).toMatchObject([
      { kind: "activity", staged: false },
      { kind: "check", staged: true },
    ]);

    await expect(
      db.query.lessonQualityDecisions.findMany({
        where: { lessonId: lesson.id, phase: "practiceLoss" },
      }),
    ).resolves.toMatchObject([
      { blocking: [{ screen: 5, stage: "repair", template: "numberLine" }] },
    ]);
  });

  it("holds back a lesson-wide recheck finding when screens changed", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview([{ ...wrongRise, screen: null }]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: null })] },
      status: "heldBack",
    });
  });

  it("stages a partial decline when the recheck repeats an unchanged screen's finding", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    const other = { ...wrongRise, screen: 1 };
    mockReview([wrongRise, other]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview([other]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "republished" });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  });

  it("keeps a declined finding final when its explanation moves", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenRight() });
    mockReview([wrongRise]);

    mockFix({
      changedScreens: [1, 4],
      lesson: withScreen(writtenTemperatureLesson(), 1, writtenRight().screens[4]!),
    });

    mockReview([{ ...wrongRise, screen: 1 }]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "republished" });
  });

  it("holds back a finding on a new copy of a declined explanation", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenRight() });
    mockReview([wrongRise]);

    mockFix({
      changedScreens: [1],
      lesson: withScreen(writtenRight(), 1, writtenRight().screens[4]!),
    });

    mockReview([{ ...wrongRise, screen: 1 }]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: 1 })] },
      status: "heldBack",
    });
  });

  it("holds back a moved explanation that lost its picture in the new slot", async () => {
    const written = writtenTemperatureLesson();
    const { lesson, plan } = await publishLesson({ lesson: written });
    mockReview([{ ...wrongRise, screen: 1 }]);

    mockFix({
      changedScreens: [1, 4],
      lesson: withScreen(withScreen(written, 1, written.screens[4]!), 4, written.screens[1]!),
    });

    mockReview([wrongRise]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [{ problem: expect.stringContaining(wrongRise.problem), screen: 4 }] },
      status: "heldBack",
    });
  });

  it("rechecks a summary-only fix of a lesson-wide finding", async () => {
    const written = writtenRight();
    const { lesson, plan } = await publishLesson({ lesson: written });
    mockReview([{ ...wrongRise, screen: null }]);

    mockFix({
      changedScreens: [],
      lesson: {
        ...written,
        summary: { ideas: [{ label: "Up", text: "A rise moves up." }], shape: "hub" },
      },
    });

    mockReview();

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "republished" });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  });

  it("reviews, fixes, rechecks and stages in separate calls", async () => {
    const { lesson, plan, draft } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);

    const reviewed = await reviewPublished({
      lessonId: lesson.id,
      plan,
      workflowRunId: randomUUID(),
    });

    expect(reviewed.status).toBe("needsFix");
    expect(checkLessonQuality).toHaveBeenCalledOnce();
    expect(fixLessonDraft).not.toHaveBeenCalled();

    if (reviewed.status !== "needsFix") {
      throw new Error("Expected findings");
    }

    mockFix({
      changedScreens: [4],
      lesson: withScreen(writtenWrong(), 4, explanation("A rise still moves down below zero.")),
    });

    const { fixPublishedDraft, recheckPublishedDraft } = await import("./published-lesson-check");
    const fixed = await fixPublishedDraft({ first: reviewed.first, state: reviewed.state });

    expect(fixLessonDraft).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ model: draft.model }),
    );

    expect(checkLessonQuality).toHaveBeenCalledOnce();

    mockReview([wrongRise]);

    if (fixed.status !== "fixed") {
      throw new Error("Expected a changed fix");
    }

    await expect(
      recheckPublishedDraft({
        before: fixed.before,
        flaggedScreens: fixed.flaggedScreens,
        state: fixed.state,
      }),
    ).resolves.toMatchObject({ status: "heldBack" });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  });

  it("stages a fix of a lesson written from official sources with the pages its screens teach from", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const [plan, guidance] = await Promise.all([
      planFixture({ goalId: goal.id }),
      sourceFixture({
        extractedText: [
          "Agency history and contact details.",
          "A forecast rise adds to the temperature, even below zero.",
        ].join(PAGE_BREAK),
        mimeType: PDF_CONTENT_TYPE,
        publisher: "National Weather Service",
        title: "Reading temperature forecasts",
      }),
    ]);

    const { lesson, plan: check } = await publishLesson({
      lesson: writtenWrong(),
      prepare: (lessonId) =>
        Promise.all([
          planItemFixture({ lessonId, planId: plan.id, position: 0, stage: 1 }),
          learnerSourceFixture({
            goalId: goal.id,
            origin: "research",
            sourceId: guidance.id,
            userId: user.id,
          }),
        ]),
    });

    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview();

    vi.mocked(citeMaterial).mockResolvedValueOnce({
      data: { citations: [{ ref: "S1:2", screen: 5 }] },
      provenance: provenance("openai/gpt-6-luna"),
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan: check, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "republished", version: 2 });

    const fixedScreen = foundRow(
      await db.query.steps.findFirst({
        where: { lessonId: lesson.id, position: 4, staged: true, version: 2 },
      }),
    );

    expect([fixedScreen.sourceId, fixedScreen.sourcePage]).toStrictEqual([guidance.id, 2]);
  });

  it("reviews a published check plan made before the repair fingerprint was added", async () => {
    const {
      lesson,
      plan: { repairBase: _repairBase, ...plan },
    } = await publishLesson();

    mockReview();

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "passed" });

    expect(checkLessonQuality).toHaveBeenCalledOnce();
  });

  it("leaves a version the reviewer passes as it is, reviewing it at flex", async () => {
    const { draft, firstReviewer, lesson, plan } = await publishLesson();
    mockReview();
    mockReview();

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "passed" });

    expect(checkLessonQuality).toHaveBeenCalledWith(
      expect.objectContaining({
        lesson: expect.objectContaining({ summary: writtenTemperatureLesson().summary }),
        serviceTier: "flex",
        writerModel: draft.model,
      }),
    );

    await checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() });

    await expect(
      db.query.lessonQualityDecisions.findMany({
        where: { lessonId: lesson.id, phase: "firstReview" },
      }),
    ).resolves.toMatchObject([
      {
        blocking: [],
        outcome: "passed",
        reviewerRunId: firstReviewer.runId,
        writerRunId: draft.runId,
      },
    ]);

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => step.version === 1 && step.retiredAt === null)).toBe(true);
  });

  it("stages the fix of what the reviewer found as the next version, its map included, which replaces the one learners get once published", async () => {
    const map = {
      ideas: [
        { label: "Below zero", text: "A temperature below zero sits under the zero mark." },
        { label: "A rise", text: "A rise moves the mark up, even below zero." },
      ],
      shape: "nested" as const,
    };

    const { draft, lesson, plan } = await publishLesson({
      lesson: { ...writtenWrong(), summary: map },
    });

    mockReview([wrongRise]);
    const fix = mockFix({ changedScreens: [4], lesson: { ...writtenRight(), summary: map } });
    mockReview();

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toStrictEqual({ savedAt: expect.any(Number), status: "republished", version: 2 });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
    expect(fixLessonDraft).toHaveBeenCalledWith(expect.objectContaining({ serviceTier: "flex" }));

    const readVersions = () =>
      Promise.all([
        listSteps(lesson.id),
        db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      ]);

    const [staged, before] = await readVersions();

    expect(readLessonMap(before.stagedSummary)).toStrictEqual(map);
    expect(staged).toHaveLength(16);
    expect(staged.every((step) => step.retiredAt === null)).toBe(true);
    expect(staged.every((step) => step.staged === (step.version === 2))).toBe(true);

    await expect(publishFixedVersion({ lessonId: lesson.id, version: 2 })).resolves.toBe(true);
    await expect(publishFixedVersion({ lessonId: lesson.id, version: 2 })).resolves.toBe(false);

    const [steps, stored] = await readVersions();
    const opened = steps.filter((step) => step.version === 1);
    const fixed = steps.filter((step) => step.version === 2);

    expect(stored).toMatchObject({ contentStatus: "completed", stagedSummary: null });
    expect(readLessonMap(stored.summary)).toStrictEqual(map);
    expect(opened).toHaveLength(8);
    expect(opened.every((step) => step.retiredAt !== null)).toBe(true);
    expect(fixed.every((step) => step.retiredAt === null && !step.staged)).toBe(true);

    expect(fixed.map((step) => step.runId)).toStrictEqual(
      fixed.map((step) => (step.position === 4 ? fix.runId : draft.runId)),
    );

    expect(fixed[4]?.content).toMatchObject({ text: "A rise moves the mark up, even below zero." });
    expect(opened[4]?.content).toMatchObject({ text: "A rise moves the mark down below zero." });
  });

  it("reads a fix again when it strayed from what was flagged, and holds back what's still wrong", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);

    const strayed = withScreen(
      writtenRight(),
      1,
      explanation("Zero is the mark where water freezes, and the rise stops there."),
    );

    mockFix({ changedScreens: [1, 4], lesson: strayed });
    mockReview([{ ...wrongRise, problem: "The screen says the rise stops at zero.", screen: 1 }]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: 1 })] },
      status: "heldBack",
    });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => step.version === 1 && step.retiredAt === null)).toBe(true);
  });

  it("answers a check run again with the fix it staged, and changes nothing once that fix took the lesson's place", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview();

    const check = () =>
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() });

    await check();

    await expect(check()).resolves.toStrictEqual({
      savedAt: expect.any(Number),
      status: "republished",
      version: 2,
    });

    await publishFixedVersion({ lessonId: lesson.id, version: 2 });

    await expect(check()).resolves.toStrictEqual({ status: "replaced" });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  });
});

describe(redraftPublishedLesson, () => {
  it("reviews a redrafted practice even when the fix made no changes", async () => {
    const { lesson, plan } = await publishLesson();
    mockDraft(writtenWrong());
    mockReview([wrongRise]);
    mockFix({ changedScreens: [], lesson: writtenWrong() });
    mockReview();

    await expect(
      redraftPublishedLesson({
        heldBackDrafts: [],
        lessonId: lesson.id,
        version: plan.version,
        workflowRunId: randomUUID(),
      }),
    ).resolves.toMatchObject({ status: "republished" });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  });

  it("replaces a version no fix put right with a fresh draft, told what held the first back", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });

    const heldBack = {
      heldBackAt: new Date().toISOString(),
      model: plan.writerModel,
      problems: [{ problem: "The rise goes down.", screen: 4 }],
      runId: randomUUID(),
    };

    const redraft = mockDraft(writtenRight());
    mockReview();

    await expect(
      redraftPublishedLesson({
        heldBackDrafts: [heldBack],
        lessonId: lesson.id,
        version: plan.version,
        workflowRunId: randomUUID(),
      }),
    ).resolves.toStrictEqual({ savedAt: expect.any(Number), status: "republished", version: 2 });

    expect(writeLessonDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ heldBackProblems: heldBack.problems, serviceTier: "flex" }),
    );

    expect(checkLessonQuality).toHaveBeenCalledOnce();

    const staged = await db.query.steps.findMany({ where: { lessonId: lesson.id, staged: true } });

    expect(staged.every((step) => step.version === 2 && step.runId === redraft.runId)).toBe(true);
  });
});

describe("published repair input changes", () => {
  it("discards a redraft when an approved plan fix lands while the writer is working", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    const corrected = { ...temperatureSpec(), description: "Read a rise that crosses zero." };
    const writing = Promise.withResolvers<null>();
    const resume = Promise.withResolvers<null>();

    vi.mocked(writeLessonDraft).mockImplementationOnce(async () => {
      writing.resolve(null);
      await resume.promise;

      return {
        data: writtenRight(),
        provenance: provenance(),
        systemPrompt: "",
        usage: {} as never,
        userPrompt: "",
      };
    });

    mockReview();

    const repair = redraftPublishedLesson({
      heldBackDrafts: [],
      lessonId: lesson.id,
      version: plan.version,
      workflowRunId: randomUUID(),
    });

    await writing.promise;

    try {
      await signInProposer();

      const fix = await proposeFix({
        changes: [{ id: lesson.id, model: "Lesson", setPlan: corrected }],
        reason: "Clarify the plan.",
      });

      const { key } = await signInStaffWithPasskey();

      await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });
    } finally {
      resume.resolve(null);
    }

    await expect(repair).resolves.toStrictEqual({ status: "replaced" });

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => !step.staged)).toBe(true);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ spec: corrected, stagedSummary: null });
  });
});

describe(citePublishedLesson, () => {
  it("cites the slides each screen of a version written from its owner's material teaches from", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const [plan, slides] = await Promise.all([
      planFixture({ goalId: goal.id }),
      sourceFixture({
        extractedText: ["Temperatures", "A rise moves up, even below zero"].join(PAGE_BREAK),
        kind: "upload",
        mimeType: PPTX_CONTENT_TYPE,
        ownerId: user.id,
        title: "Class 3",
        visibility: "private",
      }),
    ]);

    const published = await publishLesson({
      ownerId: user.id,
      prepare: (lessonId) =>
        Promise.all([
          planItemFixture({ lessonId, planId: plan.id, position: 0, stage: 1 }),
          learnerSourceFixture({ goalId: goal.id, sourceId: slides.id, userId: user.id }),
        ]),
    });

    vi.mocked(citeMaterial).mockResolvedValueOnce({
      data: {
        citations: [
          { ref: null, screen: 1 },
          { ref: "S1:2", screen: 2 },
          { ref: "S1:9", screen: 3 },
        ],
      },
      provenance: provenance("openai/gpt-6-luna"),
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    await expect(
      citePublishedLesson({
        lessonId: published.lesson.id,
        plan: published.plan,
        workflowRunId: randomUUID(),
      }),
    ).resolves.toBe(1);

    expect(citeMaterial).toHaveBeenCalledWith(
      expect.objectContaining({ documents: "material", serviceTier: "flex" }),
    );

    const steps = await listSteps(published.lesson.id);

    expect(steps.slice(0, 3).map((step) => [step.sourceId, step.sourcePage])).toStrictEqual([
      [null, null],
      [slides.id, 2],
      [null, null],
    ]);
  });
});

describe(setAsidePublishedLesson, () => {
  it("takes a lesson and its questions out of play, moves plans on and keeps what held its drafts back, while its screens stay for learners playing it", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const { lesson, plan: check } = await publishLesson();
    const published = await listSteps(lesson.id);
    const asked = published.flatMap((step) => step.itemId ?? []);

    expect(asked).toHaveLength(2);

    const item = await planItemFixture({
      lessonId: lesson.id,
      planId: plan.id,
      position: 0,
      stage: 1,
    });

    const heldBackDrafts = [
      {
        heldBackAt: new Date().toISOString(),
        model: "test/writer",
        problems: [{ problem: "The open string rings from the tuning pegs.", screen: 1 }],
        runId: randomUUID(),
      },
    ];

    await expect(
      setAsidePublishedLesson({
        heldBackDrafts,
        lessonId: lesson.id,
        repairBase:
          (await readLessonRepairBase({ lessonId: lesson.id, version: check.version })) ?? "",
        version: check.version,
      }),
    ).resolves.toBe(true);

    const [stored, planItem, steps] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { id: item.id } }),
      listSteps(lesson.id),
    ]);

    expect(stored).toMatchObject({
      contentStatus: "failed",
      heldBackDrafts,
      setAsideAt: expect.any(Date),
    });

    expect(planItem).toBeUndefined();
    expect(steps.every((step) => step.retiredAt === null)).toBe(true);

    await expect(
      db.$count(
        tables.items,
        matching.items({ id: { in: [...asked] }, retiredAt: { isNull: true } }),
      ),
    ).resolves.toBe(0);

    await expect(setAside(lesson.id, 7)).resolves.toBe(false);
  });

  it("keeps a lesson in play while a fix of its version is staged, so the fix goes live playable", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview();
    await checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() });

    await expect(setAside(lesson.id, plan.version)).resolves.toBe(false);

    await expect(publishFixedVersion({ lessonId: lesson.id, version: 2 })).resolves.toBe(true);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: null });
  });

  it("keeps a lesson in play when a staff fix approved after its review changed it in place", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);

    mockFix({
      changedScreens: [4],
      lesson: withScreen(writtenWrong(), 4, explanation("A rise still moves down below zero.")),
    });

    mockReview([wrongRise]);

    const reviewed = await checkPublishedLesson({
      lessonId: lesson.id,
      plan,
      workflowRunId: randomUUID(),
    });

    if (reviewed.status !== "heldBack") {
      throw new Error("Expected the review to hold the lesson back");
    }

    const corrected = { ...temperatureSpec(), description: "Read a rise that crosses zero." };
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: lesson.id, model: "Lesson", setPlan: corrected }],
      reason: "Clarify the plan.",
    });

    const { key } = await signInStaffWithPasskey();
    await approve({ fixId: fix.id, key });

    await expect(
      setAsidePublishedLesson({
        lessonId: lesson.id,
        repairBase: reviewed.draft.repairBase,
        version: plan.version,
      }),
    ).resolves.toBe(false);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: null, spec: corrected });
  });
});

describe(readLessonRepairBase, () => {
  it("changes when the lesson's words or its map's ideas change, not when its map gets tags", async () => {
    const { lesson } = await publishLesson();
    const read = () => readLessonRepairBase({ lessonId: lesson.id, version: 1 });
    const stored = foundRow(await db.query.lessons.findFirst({ where: { id: lesson.id } }));
    const map = readSavedLessonMap(stored.summary);
    const before = await read();

    if (!map) {
      throw new Error("Expected a lesson map");
    }

    const tagged = map.ideas.map((idea) => ({
      ...idea,
      about: "What a rise does.",
      iconPending: true,
    }));

    await db
      .update(tables.lessons)
      .set({ summary: { ...map, ideas: tagged } })
      .where(eq(tables.lessons.id, lesson.id));

    await expect(read()).resolves.toBe(before);

    const relabeled = tagged.map((idea, index) =>
      index === 0 ? { ...idea, label: "Zero" } : idea,
    );

    await db
      .update(tables.lessons)
      .set({ summary: { ...map, ideas: relabeled } })
      .where(eq(tables.lessons.id, lesson.id));

    const afterMap = await read();

    expect(afterMap).not.toBe(before);

    await db
      .update(tables.lessons)
      .set({ title: "Rises below zero" })
      .where(eq(tables.lessons.id, lesson.id));

    await expect(read()).resolves.not.toBe(afterMap);
  });
});

async function setAsideScope() {
  const [user, other, untouched, lesson, skill] = await Promise.all([
    userFixture(),
    userFixture(),
    userFixture(),
    libraryLessonFixture({ contentStatus: "completed" }),
    skillFixture(),
  ]);

  await Promise.all([
    libraryStepFixture({ lessonId: lesson.id, version: 1 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
  ]);

  const goals = await Promise.all([
    goalFixture({ userId: user.id }),
    goalFixture({ userId: user.id }),
    goalFixture({ userId: other.id }),
    goalFixture({ userId: untouched.id }),
  ]);

  const plans = await Promise.all(
    goals.map((goal) =>
      planFixture({ goalId: goal.id, sourceSkillIds: goal.userId === user.id ? [skill.id] : [] }),
    ),
  );

  const [item] = await Promise.all([
    planItemFixture({ lessonId: lesson.id, planId: plans[0]!.id }),
    planItemFixture({ lessonId: lesson.id, planId: plans[2]!.id }),
  ]);

  return { item: item!, lesson, other, plans, untouched, user };
}

describe("set-aside selection admission", () => {
  it("retries plan refreshes after the published hold-back was already saved", async () => {
    const { lesson } = await setAsideScope();

    const renew = vi
      .spyOn(refresh, "refreshGoalPath")
      .mockRejectedValueOnce(new Error("Refresh interrupted"));

    try {
      await expect(setAside(lesson.id, 1)).rejects.toThrow("Refresh interrupted");

      const calls = renew.mock.calls.length;

      await expect(setAside(lesson.id, 1)).resolves.toBe(false);

      expect(renew).toHaveBeenCalledTimes(calls * 2);
    } finally {
      renew.mockRestore();
    }
  });

  it("marks dependent plans once, and leaves rejected and repeated calls unchanged", async () => {
    const { lesson, plans } = await setAsideScope();

    await expect(setAside(lesson.id, 7)).resolves.toBe(false);
    await expect(setAside(lesson.id, 1)).resolves.toBe(true);

    await Promise.all(
      plans.map((plan) =>
        expect(
          db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
        ).resolves.toMatchObject({
          inputVersion: plan.inputVersion + Number(plan.id !== plans[3]!.id),
        }),
      ),
    );

    await expect(setAside(lesson.id, 1)).resolves.toBe(false);
  });

  it("marks before the lesson lock and rolls back a version that loses while admission waits", async () => {
    const { lesson, plans, item } = await setAsideScope();

    const holder = holdPlanLock({
      beforeCommit: async (tx) => {
        await tx.execute(
          sql`SELECT id FROM library_lessons WHERE id = ${lesson.id}::uuid FOR UPDATE`,
        );

        await tx
          .update(tables.steps)
          .set({ version: 2 })
          .where(eq(tables.steps.lessonId, lesson.id));
      },
      planId: plans[0]!.id,
    });

    const pid = await holder.pid;
    const pending = setAside(lesson.id, 1);

    try {
      await waitForBlockedStatement(pid, /SELECT plan.id, goal.user_id/u);
    } finally {
      holder.release();
      await Promise.all([holder.done, pending]);
    }

    await expect(pending).resolves.toBe(false);

    await Promise.all(
      plans.map((plan) =>
        expect(
          db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
        ).resolves.toMatchObject({ inputVersion: plan.inputVersion }),
      ),
    );

    await expect(db.query.planItems.findFirst({ where: { id: item.id } })).resolves.toMatchObject({
      status: "todo",
    });

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: null });
  });

  it("commits one selection change for two set-aside requests that race", async () => {
    const { lesson, plans } = await setAsideScope();
    const holder = holdPlanLock({ planId: plans[0]!.id });
    const pid = await holder.pid;

    const calls = Promise.all([setAside(lesson.id, 1), setAside(lesson.id, 1)]);

    try {
      await waitForBlockedStatement(pid, /SELECT plan.id, goal.user_id/u, 2);
    } finally {
      holder.release();
      await Promise.all([holder.done, calls]);
    }

    const outcomes = await calls;

    expect(outcomes.toSorted((a, b) => Number(a) - Number(b))).toStrictEqual([false, true]);

    await expect(
      db.query.plans.findFirst({ where: { id: plans[0]!.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: plans[0]!.inputVersion + 1 });
  });
});
