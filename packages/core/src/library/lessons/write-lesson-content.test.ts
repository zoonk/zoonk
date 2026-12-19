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
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { temperatureSpec, writtenTemperatureLesson } from "../quality/_test-utils/written-lessons";
import { PAGE_BREAK } from "../sources/source-contract";
import { PPTX_CONTENT_TYPE } from "../sources/source-limits";
import { STEP_CONTRACT_VERSION, parseStepContent } from "../steps/contract/step-contract";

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

async function createClaimedLesson({ ownerId = null }: { ownerId?: string | null } = {}) {
  const workflowRunId = randomUUID();
  const skill = await skillFixture({ name: "Add a rise to a temperature below zero" });

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    ...(ownerId ? { ownerId, visibility: "private" as const } : {}),
    spec: temperatureSpec(),
    specStatus: "completed",
  });

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

  return { lesson, skill, workflowRunId };
}

function listSteps(lessonId: string) {
  return prisma.step.findMany({
    include: { item: true },
    orderBy: { position: "asc" },
    where: { lessonId },
  });
}

function review(issues: { screen: number; problem: string; fix: string }[] = []) {
  return {
    data: { issues },
    provenance: provenance("reviewer"),
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  };
}

describe(writeLessonContent, () => {
  beforeEach(() => {
    vi.mocked(checkLessonQuality).mockResolvedValue(review());
  });

  it("writes nothing for a run that doesn't hold the content claim", async () => {
    const lesson = await libraryLessonFixture({ spec: temperatureSpec() });

    await expect(
      writeLessonContent({ lessonId: lesson.id, workflowRunId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "notClaimed" });

    expect(writeLessonDraft).not.toHaveBeenCalled();
  });

  it("reviews practice before saving and leaves no duplicate background review", async () => {
    const { lesson, skill, workflowRunId } = await createClaimedLesson();
    const written = writtenTemperatureLesson();
    const draft = mockDraft(written);

    const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

    expect(result).toStrictEqual({
      check: {
        cite: false,
        lesson: written,
        repairBase: expect.any(String),
        review: false,
        version: 1,
        writerModel: draft.model,
        writerRunId: draft.runId,
      },
      fixed: false,
      status: "published",
      stepCount: 8,
    });

    expect(checkLessonQuality).toHaveBeenCalledOnce();

    await expect(
      prisma.lessonQualityDecision.findMany({
        orderBy: { id: "asc" },
        where: { lessonId: lesson.id },
      }),
    ).resolves.toMatchObject([
      { outcome: "passed", phase: "codeCheck", reviewerRunId: null, writerRunId: draft.runId },
      {
        outcome: "passed",
        phase: "firstReview",
        reviewerRunId: expect.any(String),
        writerRunId: draft.runId,
      },
    ]);

    const [steps, stored] = await Promise.all([
      listSteps(lesson.id),
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ]);

    expect(stored).toMatchObject({ contentRunId: workflowRunId, contentStatus: "running" });

    expect(stored.summary).toStrictEqual(writtenTemperatureLesson().summary);

    expect(steps.map((step) => [step.position, step.kind, step.runId, step.skillId])).toStrictEqual(
      [
        "hook",
        "explanation",
        "workedExample",
        "check",
        "explanation",
        "activity",
        "check",
        "check",
      ].map((kind, position) => [position, kind, draft.runId, position === 0 ? null : skill.id]),
    );

    expect(steps[3]?.item).toMatchObject({
      format: "numeric",
      runId: draft.runId,
      skillId: skill.id,
    });

    expect(steps[6]?.itemId).toBeNull();

    expect(steps[7]?.item).toMatchObject({
      content: { question: "What will the thermometer show?", select: 1 },
      format: "multipleChoice",
      runId: draft.runId,
      skillId: skill.id,
    });

    expect(steps.filter((step) => step.itemId !== null)).toHaveLength(2);

    for (const { content, contractVersion, kind } of steps) {
      expect(() => parseStepContent(kind, content)).not.toThrow();
      expect(contractVersion).toBe(STEP_CONTRACT_VERSION);
    }
  });

  it("stores the sentence each question rests on when its quote is on that screen, and stores null for one that is not", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const written = writtenTemperatureLesson();
    const application = written.screens[7];

    if (application?.kind !== "check") {
      throw new Error("The application is a check.");
    }

    mockDraft(
      withScreen(written, 7, {
        ...application,
        basis: { quote: "Climb to zero first, then keep going.", screen: 3 },
      }),
    );

    await writeLessonContent({ lessonId: lesson.id, workflowRunId });
    const steps = await listSteps(lesson.id);

    expect(steps.map((step) => (step.content as { basis?: unknown }).basis)).toStrictEqual([
      undefined,
      undefined,
      undefined,
      { position: 1, quote: "A rise always moves **up** the thermometer." },
      undefined,
      undefined,
      { position: 2, quote: "First climb to zero: that takes 3 degrees." },
      null,
    ]);
  });

  it("fixes what the code checks found, then records the fix's run on the screens it changed", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const written = writtenTemperatureLesson();

    const framed = {
      ...written.screens[1],
      text: "In this lesson, see why. A rise always moves **up** the thermometer.",
    } as WrittenScreen;

    const draft = mockDraft(withScreen(written, 1, framed));
    const fix = mockFix({ changedScreens: [1], lesson: written });

    const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

    expect(result).toMatchObject({ check: { lesson: written }, fixed: true, status: "published" });
    expect(checkLessonQuality).toHaveBeenCalledOnce();

    expect(vi.mocked(fixLessonDraft).mock.calls[0]?.[0].problems).toStrictEqual([
      expect.objectContaining({ screen: 1, source: "check" }),
    ]);

    const steps = await listSteps(lesson.id);

    expect(steps.map((step) => step.runId)).toStrictEqual(
      steps.map((step) => (step.position === 1 ? fix.runId : draft.runId)),
    );
  });

  it("repairs a private practice before falling back to a check and recording the lost tool", async () => {
    const user = await userFixture();
    const { lesson, workflowRunId } = await createClaimedLesson({ ownerId: user.id });
    const written = writtenTemperatureLesson();
    const check = written.screens[7];

    if (check?.kind !== "check") {
      throw new Error("The application must be a check");
    }

    const broken = withScreen(written, 5, {
      content: "{}",
      kind: "activity",
      template: "numberLine",
    });

    const fallback = withScreen(written, 5, {
      ...check,
      basis: { quote: "First climb to zero: that takes 3 degrees.", screen: 3 },
      question: "Where does the dot stop after the rise?",
    });

    mockDraft(broken);
    mockFix({ changedScreens: [], lesson: broken });
    const fixed = mockFix({ changedScreens: [5], lesson: fallback });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { status: "published" },
    );

    const steps = await listSteps(lesson.id);

    expect(steps[5]).toMatchObject({ kind: "check", runId: fixed.runId });

    await expect(
      prisma.lessonQualityDecision.findMany({ where: { lessonId: lesson.id } }),
    ).resolves.toMatchObject([
      {
        blocking: [
          { reason: "invalidContent", screen: 5, stage: "repair", template: "numberLine" },
        ],
        phase: "practiceLoss",
        writerRunId: fixed.runId,
      },
    ]);
  });

  it("holds back a lesson that still fails after its fix pass", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();

    const filler = withScreen(
      writtenTemperatureLesson(),
      4,
      explanation("It's worth noting that zero is a mark."),
    );

    mockDraft(filler);
    mockFix({ changedScreens: [], lesson: filler });

    const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

    expect(result).toStrictEqual({
      problems: [expect.objectContaining({ screen: 4, source: "code" })],
      status: "heldBack",
    });

    const [steps, stored] = await Promise.all([
      listSteps(lesson.id),
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ]);

    expect(steps).toStrictEqual([]);
    expect(stored.contentStatus).toBe("pending");

    expect(fixLessonDraft).toHaveBeenCalledOnce();
    expect(stored.setAsideAt).toBeNull();

    await expect(
      prisma.lessonQualityDecision.findMany({
        orderBy: { id: "asc" },
        where: { lessonId: lesson.id },
      }),
    ).resolves.toMatchObject([
      {
        blocking: [expect.objectContaining({ screen: 4, source: "code" })],
        outcome: "needsFix",
        phase: "codeCheck",
      },
    ]);
  });

  it("sets a private lesson aside when its fix passes leave it failing, without a fresh draft", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const { lesson, workflowRunId } = await createClaimedLesson({ ownerId: user.id });
    const item = await planItemFixture({ lessonId: lesson.id, planId: plan.id, stage: 1 });

    const filler = withScreen(
      writtenTemperatureLesson(),
      4,
      explanation("It's worth noting that zero is a mark."),
    );

    mockDraft(filler);
    mockFix({ changedScreens: [], lesson: filler });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { status: "heldBack" },
    );

    const [stored, planItem] = await Promise.all([
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
      prisma.planItem.findUnique({ where: { id: item.id } }),
    ]);

    expect(stored.contentStatus).toBe("failed");
    expect(stored.setAsideAt).toBeInstanceOf(Date);
    expect(planItem).toBeNull();

    await expect(
      prisma.lessonQualityDecision.count({ where: { lessonId: lesson.id } }),
    ).resolves.toBe(0);
  });

  it("reviews private practice before publication without scheduling a second review", async () => {
    const user = await userFixture();
    const { lesson, workflowRunId } = await createClaimedLesson({ ownerId: user.id });
    mockDraft(writtenTemperatureLesson());

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { cite: false, review: false }, status: "published" },
    );

    expect(checkLessonQuality).toHaveBeenCalledOnce();
  });

  it("publishes a check and records what the writer could not ask the learner to do", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const written = writtenTemperatureLesson();
    const check = written.screens[7];

    if (check?.kind !== "check") {
      throw new Error("Expected a check");
    }

    const practiceGap = {
      action: "Read the temperature on a dial",
      limitation: "The line only moves a dot.",
    };

    mockDraft(
      withScreen(written, 5, {
        ...check,
        practiceGap,
        question: "Where does the dot stop after the rise?",
      }),
    );

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { review: true }, status: "published" },
    );

    expect(fixLessonDraft).not.toHaveBeenCalled();

    await expect(
      prisma.lessonQualityDecision.findFirst({
        where: { lessonId: lesson.id, phase: "practiceLoss" },
      }),
    ).resolves.toMatchObject({
      blocking: [
        {
          ...practiceGap,
          reason: "missingTool",
          screen: 5,
          skill: expect.any(String),
          stage: "write",
          template: "numberLine",
        },
      ],
    });
  });

  it("never saves a rejected practice even when the fixer returns it unchanged", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const written = writtenTemperatureLesson();
    const check = written.screens[7];

    if (check?.kind !== "check") {
      throw new Error("Expected a check");
    }

    mockDraft(written);

    vi.mocked(checkLessonQuality).mockImplementation(async () => {
      await expect(listSteps(lesson.id)).resolves.toStrictEqual([]);

      return review([
        { fix: "Accept either direction", problem: "Rejects a valid move", screen: 5 },
      ]);
    });

    mockFix({ changedScreens: [], lesson: written });

    mockFix({
      changedScreens: [5],
      lesson: withScreen(written, 5, {
        ...check,
        question: "Where does the dot stop after the rise?",
      }),
    });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { review: true }, status: "published" },
    );

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    const steps = await listSteps(lesson.id);

    expect(steps[5]?.kind).toBe("check");
  });

  it("sends a long sentence to one fix and publishes the lesson even when the fix keeps it", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const long = `A rise ${"always moves the mark up the thermometer ".repeat(5)}even below zero.`;
    const draft = withScreen(writtenTemperatureLesson(), 1, explanation(long));

    mockDraft(draft);
    mockFix({ changedScreens: [], lesson: draft });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { fixed: true, status: "published" },
    );

    expect(fixLessonDraft).toHaveBeenCalledOnce();

    await expect(
      prisma.lessonQualityDecision.findFirstOrThrow({
        where: { lessonId: lesson.id, phase: "codeCheck" },
      }),
    ).resolves.toMatchObject({
      blocking: [expect.objectContaining({ code: "longSentence", source: "code" })],
    });
  });

  it("writes a private lesson from its owner's material and leaves its citations to the check after publishing", async () => {
    const user = await userFixture();
    const { lesson, workflowRunId } = await createClaimedLesson({ ownerId: user.id });
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    const [slides] = await Promise.all([
      sourceFixture({
        extractedText: ["Temperatures", "A rise moves up, even below zero"].join(PAGE_BREAK),
        kind: "upload",
        mimeType: PPTX_CONTENT_TYPE,
        ownerId: user.id,
        title: "Class 3",
        visibility: "private",
      }),
      planItemFixture({ lessonId: lesson.id, planId: plan.id, position: 0, stage: 1 }),
    ]);

    const other = await goalFixture({ userId: user.id });

    await prisma.learnerSaying.createMany({
      data: [
        { source: "settings", text: "Use football examples", userId: user.id },
        { goalId: goal.id, source: "settings", text: "Use tables", userId: user.id },
        { goalId: other.id, source: "settings", text: "Use charts", userId: user.id },
        {
          removedAt: new Date(),
          source: "settings",
          text: "Use cooking examples",
          userId: user.id,
        },
      ],
    });

    await learnerSourceFixture({ goalId: goal.id, sourceId: slides.id, userId: user.id });
    mockDraft(writtenTemperatureLesson());

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { cite: true, review: false }, status: "published" },
    );

    expect(vi.mocked(writeLessonDraft).mock.calls.at(-1)?.[0].lens).toStrictEqual([
      { form: null, text: "Use football examples" },
      { form: null, text: "Use tables" },
    ]);

    expect(vi.mocked(writeLessonDraft).mock.calls.at(-1)?.[0].material).toContain(
      '<page ref="S1:2" of="Class 3, slide 2">',
    );

    expect(citeMaterial).not.toHaveBeenCalled();

    const steps = await listSteps(lesson.id);

    expect(steps.every((step) => step.sourceId === null)).toBe(true);
  });

  it("publishes a rewrite of a lesson taken out of play as its next version, keeping the old screens for learners playing them", async () => {
    const { lesson } = await createClaimedLesson();
    const old = await libraryStepFixture({ lessonId: lesson.id, position: 0 });
    const workflowRunId = randomUUID();

    await prisma.lesson.update({
      data: { contentRunId: null, contentStatus: "failed" },
      where: { id: lesson.id },
    });

    await expect(
      claimLibraryGeneration({ id: lesson.id, target: "lessonContent", workflowRunId }),
    ).resolves.toBe("claimed");

    mockDraft(writtenTemperatureLesson());

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { version: 2 }, status: "published" },
    );

    const steps = await listSteps(lesson.id);
    const current = steps.filter((step) => step.retiredAt === null);

    expect(current.map((step) => step.version)).toStrictEqual(Array.from({ length: 8 }, () => 2));

    expect(steps.find((step) => step.id === old.id)).toMatchObject({
      retiredAt: expect.any(Date),
      version: 1,
    });
  });

  it("saves nothing when another run took the claim while this one was writing", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const draft = writtenTemperatureLesson();

    vi.mocked(writeLessonDraft).mockImplementationOnce(async () => {
      await prisma.lesson.update({
        data: { contentRunId: randomUUID() },
        where: { id: lesson.id },
      });

      return {
        data: draft,
        provenance: provenance(),
        systemPrompt: "",
        usage: {} as never,
        userPrompt: "",
      };
    });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toStrictEqual(
      { status: "notClaimed" },
    );

    await expect(listSteps(lesson.id)).resolves.toStrictEqual([]);
  });
});
