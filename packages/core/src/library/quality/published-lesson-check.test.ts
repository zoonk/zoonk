import { randomUUID } from "node:crypto";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { citeMaterial } from "@zoonk/ai/tasks/material/cite-material";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { holdPlanLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { settlePublishedDraft } from "../../_test-utils/settle-published-draft";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import * as refresh from "../../plans/refresh-goal-plan";
import {
  approve,
  proposeFix,
  signInApprover,
  signInProposer,
} from "../../staff/content-fixes/_test-utils/content-fix-steps";
import { completeLessonContent } from "../generation/lesson-generation-state";
import { readLessonMap } from "../lessons/lesson-map";
import { PAGE_BREAK, PDF_CONTENT_TYPE, PPTX_CONTENT_TYPE } from "../sources/source-contract";
import { temperatureSpec, writtenTemperatureLesson } from "./_test-utils/written-lessons";
import { citePublishedLesson } from "./cite-published-lesson";
import {
  publishFixedVersion,
  checkPublishedLesson as reviewPublished,
  redraftPublishedLesson as writePublished,
} from "./published-lesson-check";
import { setAsidePublishedLesson } from "./set-aside-published-lesson";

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
    exampleLineIdea: null,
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
  const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

  if (result.status !== "published") {
    throw new Error(`The test lesson wasn't published: ${result.status}`);
  }

  await completeLessonContent({ lessonId: lesson.id, workflowRunId });

  return { draft, lesson, plan: result.check };
}

function listSteps(lessonId: string) {
  return prisma.step.findMany({
    orderBy: [{ version: "asc" }, { position: "asc" }],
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

  it("rechecks and stages a fix that changes only another screen", async () => {
    const written = writtenRight();
    const { lesson, plan } = await publishLesson({ lesson: written });
    mockReview([wrongRise]);

    mockFix({
      changedScreens: [1],
      lesson: withScreen(written, 1, explanation("A thermometer measures temperature.")),
    });

    mockReview();

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "republished" });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    const steps = await listSteps(lesson.id);

    expect(steps.some((step) => step.staged)).toBe(true);
  });

  it("holds back a new unchanged screen finding the first review never flagged", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview([{ ...wrongRise, screen: 1 }]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: 1 })] },
      status: "heldBack",
    });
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

  it("holds back code problems even when the review repeats a declined finding", async () => {
    const written = writtenRight();
    const { lesson, plan } = await publishLesson({ lesson: written });
    mockReview([wrongRise]);

    mockFix({
      changedScreens: [1],
      lesson: withScreen(written, 1, explanation("[Insert example]")),
    });

    mockReview([wrongRise]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: 1 })] },
      status: "heldBack",
    });
  });

  it("holds back a finding on a changed summary", async () => {
    const written = writtenRight();
    const { lesson, plan } = await publishLesson({ lesson: written });
    const issue = { ...wrongRise, screen: null };
    mockReview([issue]);

    mockFix({
      changedScreens: [],
      lesson: {
        ...written,
        summary: { ideas: [{ label: "Down", text: "A rise moves down." }], shape: "hub" },
      },
    });

    mockReview([issue]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: null })] },
      status: "heldBack",
    });
  });

  it("keeps a wholly unchanged live lesson after a lesson-wide finding", async () => {
    const written = writtenRight();
    const { lesson, plan } = await publishLesson({ lesson: written });
    mockReview([{ ...wrongRise, screen: null }]);
    mockFix({ changedScreens: [], lesson: structuredClone(written) });

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "passed" });

    expect(checkLessonQuality).toHaveBeenCalledOnce();

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => !step.staged)).toBe(true);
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
          planItemFixture({ lessonId, phase: 0, planId: plan.id, position: 0 }),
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

    const fixedScreen = await prisma.step.findFirstOrThrow({
      where: { lessonId: lesson.id, position: 4, staged: true, version: 2 },
    });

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
    const { draft, lesson, plan } = await publishLesson();
    const reviewer = mockReview();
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
      prisma.lessonQualityDecision.findMany({
        where: { lessonId: lesson.id, phase: "firstReview" },
      }),
    ).resolves.toMatchObject([
      { blocking: [], outcome: "passed", reviewerRunId: reviewer.runId, writerRunId: draft.runId },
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
        prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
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

  it("holds back a changed fix that the reviewer still finds wrong", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);

    mockFix({
      changedScreens: [4],
      lesson: withScreen(writtenWrong(), 4, explanation("A rise still moves down below zero.")),
    });

    mockReview([wrongRise]);

    await expect(
      checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() }),
    ).resolves.toMatchObject({ status: "heldBack" });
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

  it("keeps the pictures the replaced version had for screens asking for the same picture", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    const picture = await mediaAssetFixture();

    await prisma.step.updateMany({
      data: { mediaAssetId: picture.id },
      where: { lessonId: lesson.id, position: 1 },
    });

    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview();
    await checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() });

    const fixed = await prisma.step.findFirstOrThrow({
      where: { lessonId: lesson.id, position: 1, version: 2 },
    });

    expect(fixed.mediaAssetId).toBe(picture.id);
  });
});

describe(redraftPublishedLesson, () => {
  it("holds back an untouched code problem when a redraft fix changes another screen", async () => {
    const { lesson, plan } = await publishLesson();
    const unfinished = withScreen(writtenWrong(), 1, explanation("[Insert example]"));
    mockDraft(unfinished);
    mockReview([{ ...wrongRise, problem: "The screen contains a placeholder.", screen: 1 }]);

    mockFix({
      changedScreens: [4],
      lesson: withScreen(writtenRight(), 1, explanation("[Insert example]")),
    });

    mockReview();

    await expect(
      redraftPublishedLesson({
        heldBackDrafts: [],
        lessonId: lesson.id,
        version: plan.version,
        workflowRunId: randomUUID(),
      }),
    ).resolves.toMatchObject({
      draft: { problems: [expect.objectContaining({ screen: 1 })] },
      status: "heldBack",
    });

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  });

  it("skips the review of an unchanged fix of a redraft", async () => {
    const { lesson, plan } = await publishLesson();
    mockDraft(writtenWrong());
    mockReview([wrongRise]);
    mockFix({ changedScreens: [], lesson: writtenWrong() });

    await expect(
      redraftPublishedLesson({
        heldBackDrafts: [],
        lessonId: lesson.id,
        version: plan.version,
        workflowRunId: randomUUID(),
      }),
    ).resolves.toMatchObject({ status: "republished" });

    expect(checkLessonQuality).toHaveBeenCalledOnce();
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

    const staged = await prisma.step.findMany({ where: { lessonId: lesson.id, staged: true } });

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

      const { key } = await signInApprover();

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
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ spec: corrected, stagedSummary: null });
  });

  it("discards a repair after an approved screen fix edits the same version in place", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);

    const reviewed = await reviewPublished({
      lessonId: lesson.id,
      plan,
      workflowRunId: randomUUID(),
    });

    const screen = await prisma.step.findFirstOrThrow({
      where: { kind: "explanation", lessonId: lesson.id, position: 4 },
    });

    const content = { text: "A rise moves the mark toward the top.", title: "Up is up" };

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: screen.id, model: "Step", set: { content } }],
      reason: "Correct the explanation.",
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview();

    await expect(settlePublishedDraft(reviewed)).resolves.toStrictEqual({ status: "replaced" });

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => step.version === plan.version)).toBe(true);

    await expect(
      prisma.step.findUniqueOrThrow({ where: { id: screen.id } }),
    ).resolves.toMatchObject({ content, version: plan.version });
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
          planItemFixture({ lessonId, phase: 0, planId: plan.id, position: 0 }),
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

  it("cites a shared lesson from the public sources its facts come from as official documents", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const [plan, guidance] = await Promise.all([
      planFixture({ goalId: goal.id }),
      sourceFixture({
        extractedText: [
          "Agency history and contact details.",
          "A forecast rise adds to the temperature, even below zero: from −3 °C, a rise of 5 degrees reads 2 °C on the thermometer.",
        ].join(PAGE_BREAK),
        mimeType: PDF_CONTENT_TYPE,
        publisher: "National Weather Service",
        title: "Reading temperature forecasts",
      }),
    ]);

    const published = await publishLesson({
      prepare: (lessonId) =>
        Promise.all([
          planItemFixture({ lessonId, phase: 0, planId: plan.id, position: 0 }),
          learnerSourceFixture({
            goalId: goal.id,
            origin: "research",
            sourceId: guidance.id,
            userId: user.id,
          }),
        ]),
    });

    vi.mocked(citeMaterial).mockResolvedValueOnce({
      data: { citations: [{ ref: null, screen: 1 }] },
      provenance: provenance("openai/gpt-6-luna"),
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    await citePublishedLesson({
      lessonId: published.lesson.id,
      plan: published.plan,
      workflowRunId: randomUUID(),
    });

    expect(citeMaterial).toHaveBeenLastCalledWith(
      expect.objectContaining({ documents: "sources", serviceTier: "flex" }),
    );
  });

  it("throws when the citing call fails, so the workflow step citing the version retries it", async () => {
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
          planItemFixture({ lessonId, phase: 0, planId: plan.id, position: 0 }),
          learnerSourceFixture({ goalId: goal.id, sourceId: slides.id, userId: user.id }),
        ]),
    });

    const busy = new Error("The provider is overloaded");
    vi.mocked(citeMaterial).mockRejectedValueOnce(busy);

    await expect(
      citePublishedLesson({
        lessonId: published.lesson.id,
        plan: published.plan,
        workflowRunId: randomUUID(),
      }),
    ).rejects.toBe(busy);
  });
});

describe(setAsidePublishedLesson, () => {
  it("takes a lesson and its questions out of play and moves plans on, while its screens stay for learners playing it", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const { lesson, plan: check } = await publishLesson();
    const published = await listSteps(lesson.id);
    const asked = published.flatMap((step) => step.itemId ?? []);

    expect(asked).toHaveLength(2);

    const item = await planItemFixture({
      lessonId: lesson.id,
      phase: 0,
      planId: plan.id,
      position: 0,
    });

    await expect(
      setAsidePublishedLesson({ lessonId: lesson.id, version: check.version }),
    ).resolves.toBe(true);

    const [stored, planItem, steps] = await Promise.all([
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
      prisma.planItem.findUniqueOrThrow({ where: { id: item.id } }),
      listSteps(lesson.id),
    ]);

    expect(stored).toMatchObject({ contentStatus: "failed", setAsideAt: expect.any(Date) });
    expect(planItem.status).toBe("skipped");
    expect(steps.every((step) => step.retiredAt === null)).toBe(true);

    await expect(
      prisma.item.count({ where: { id: { in: asked }, retiredAt: null } }),
    ).resolves.toBe(0);

    await expect(setAsidePublishedLesson({ lessonId: lesson.id, version: 7 })).resolves.toBe(false);
  });

  it("keeps a lesson in play while a fix of its version is staged, so the fix goes live playable", async () => {
    const { lesson, plan } = await publishLesson({ lesson: writtenWrong() });
    mockReview([wrongRise]);
    mockFix({ changedScreens: [4], lesson: writtenRight() });
    mockReview();
    await checkPublishedLesson({ lessonId: lesson.id, plan, workflowRunId: randomUUID() });

    await expect(
      setAsidePublishedLesson({ lessonId: lesson.id, version: plan.version }),
    ).resolves.toBe(false);

    await expect(publishFixedVersion({ lessonId: lesson.id, version: 2 })).resolves.toBe(true);

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: null });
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
      .spyOn(refresh, "refreshGoalPlan")
      .mockRejectedValueOnce(new Error("Refresh interrupted"));

    try {
      await expect(setAsidePublishedLesson({ lessonId: lesson.id, version: 1 })).rejects.toThrow(
        "Refresh interrupted",
      );

      const calls = renew.mock.calls.length;

      await expect(setAsidePublishedLesson({ lessonId: lesson.id, version: 1 })).resolves.toBe(
        false,
      );

      expect(renew).toHaveBeenCalledTimes(calls * 2);
    } finally {
      renew.mockRestore();
    }
  });

  it("marks dependent plans once, and leaves rejected and repeated calls unchanged", async () => {
    const { lesson, plans } = await setAsideScope();

    await expect(setAsidePublishedLesson({ lessonId: lesson.id, version: 7 })).resolves.toBe(false);
    await expect(setAsidePublishedLesson({ lessonId: lesson.id, version: 1 })).resolves.toBe(true);

    await Promise.all(
      plans.map((plan) =>
        expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
          inputVersion: plan.inputVersion + Number(plan.id !== plans[3]!.id),
        }),
      ),
    );

    await expect(setAsidePublishedLesson({ lessonId: lesson.id, version: 1 })).resolves.toBe(false);
  });

  it("marks before the lesson lock and rolls back a version that loses while admission waits", async () => {
    const { lesson, plans, item } = await setAsideScope();

    const holder = holdPlanLock({
      beforeCommit: async (tx) => {
        await tx.$queryRaw`SELECT id FROM library_lessons WHERE id = ${lesson.id}::uuid FOR UPDATE`;
        await tx.step.updateMany({ data: { version: 2 }, where: { lessonId: lesson.id } });
      },
      planId: plans[0]!.id,
    });

    const pid = await holder.pid;
    const pending = setAsidePublishedLesson({ lessonId: lesson.id, version: 1 });

    try {
      await waitForBlockedStatement(pid, /SELECT plan.id, goal.user_id/u);
    } finally {
      holder.release();
      await Promise.all([holder.done, pending]);
    }

    await expect(pending).resolves.toBe(false);

    await Promise.all(
      plans.map((plan) =>
        expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
          inputVersion: plan.inputVersion,
        }),
      ),
    );

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: item.id } }),
    ).resolves.toMatchObject({ status: "todo" });

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: null });
  });

  it("commits one selection change for two set-aside requests that race", async () => {
    const { lesson, plans } = await setAsideScope();
    const holder = holdPlanLock({ planId: plans[0]!.id });
    const pid = await holder.pid;

    const calls = Promise.all([
      setAsidePublishedLesson({ lessonId: lesson.id, version: 1 }),
      setAsidePublishedLesson({ lessonId: lesson.id, version: 1 }),
    ]);

    try {
      await waitForBlockedStatement(pid, /SELECT plan.id, goal.user_id/u, 2);
    } finally {
      holder.release();
      await Promise.all([holder.done, calls]);
    }

    const outcomes = await calls;

    expect(outcomes.toSorted((a, b) => Number(a) - Number(b))).toStrictEqual([false, true]);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: plans[0]!.id } }),
    ).resolves.toMatchObject({ inputVersion: plans[0]!.inputVersion + 1 });
  });
});
