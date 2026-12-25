import { randomUUID } from "node:crypto";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { citeMaterial } from "@zoonk/ai/tasks/material/cite-material";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { numberLineActivity } from "../quality/_test-utils/number-line-activity";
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
  return db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId },
    with: { item: true },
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
      db.query.lessonQualityDecisions.findMany({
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
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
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

  it("repairs code and practice findings together and credits both changed screens", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const written = writtenTemperatureLesson();

    const framed = {
      ...written.screens[1],
      text: "In this lesson, see why. A rise always moves **up** the thermometer.",
    } as WrittenScreen;

    const draft = mockDraft(
      withScreen(withScreen(written, 1, framed), 5, {
        content: JSON.stringify({
          ...numberLineActivity,
          opening: "The morning starts below zero and warms up.",
          prompt: "Move the dot to 5.",
        }),
        kind: "activity",
        template: "numberLine",
      }),
    );

    vi.mocked(checkLessonQuality).mockResolvedValueOnce(
      review([{ fix: "Ask for the rise", problem: "The prompt gives the answer", screen: 5 }]),
    );

    const fix = mockFix({ changedScreens: [1, 5], lesson: written });

    const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

    expect(result).toMatchObject({ check: { lesson: written }, fixed: true, status: "published" });
    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
    expect(fixLessonDraft).toHaveBeenCalledOnce();

    expect(vi.mocked(fixLessonDraft).mock.calls[0]?.[0].problems).toStrictEqual([
      expect.objectContaining({ screen: 1, source: "check" }),
      expect.objectContaining({ screen: 5, source: "review" }),
    ]);

    const steps = await listSteps(lesson.id);

    expect(steps.map((step) => step.runId)).toStrictEqual(
      steps.map((step) => ([1, 5].includes(step.position) ? fix.runId : draft.runId)),
    );
  });

  it("repairs a private practice before falling back to a check and recording the lost tool", async () => {
    const user = await userFixture();
    const { lesson, workflowRunId } = await createClaimedLesson({ ownerId: user.id });
    const written = writtenTemperatureLesson();

    const broken = withScreen(written, 5, {
      content: "{}",
      kind: "activity",
      template: "numberLine",
    });

    const draft = mockDraft(broken);
    const fixed = mockFix({ changedScreens: [], lesson: broken });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { review: false }, status: "published", stepCount: 7 },
    );

    expect(fixLessonDraft).toHaveBeenCalledOnce();
    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    const steps = await listSteps(lesson.id);

    expect(steps[5]).toMatchObject({
      content: { question: "Why is −3 °C plus 5 degrees equal to 2 °C?" },
      kind: "check",
      runId: draft.runId,
    });

    const stored = foundRow(
      await db.query.lessons.findFirst({ columns: { spec: true }, where: { id: lesson.id } }),
    );

    expect(stored.spec).toMatchObject({
      screens: temperatureSpec().screens.filter((_, index) => index !== 5),
    });

    await expect(
      db.query.lessonQualityDecisions.findMany({ where: { lessonId: lesson.id } }),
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
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ]);

    expect(steps).toStrictEqual([]);
    expect(stored.contentStatus).toBe("pending");

    expect(fixLessonDraft).toHaveBeenCalledOnce();
    expect(stored.setAsideAt).toBeNull();

    await expect(
      db.query.lessonQualityDecisions.findMany({
        orderBy: { id: "asc" },
        where: { lessonId: lesson.id },
      }),
    ).resolves.toMatchObject([
      {
        blocking: [expect.objectContaining({ screen: 4, source: "code" })],
        outcome: "needsFix",
        phase: "codeCheck",
      },
      { outcome: "passed", phase: "firstReview" },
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
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { id: item.id } }),
    ]);

    expect(stored.contentStatus).toBe("failed");
    expect(stored.setAsideAt).toBeInstanceOf(Date);
    expect(planItem).toBeUndefined();

    await expect(
      db.$count(
        tables.lessonQualityDecisions,
        eq(tables.lessonQualityDecisions.lessonId, lesson.id),
      ),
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
        question: "What temperature follows the rise?",
      }),
    );

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { review: false }, status: "published" },
    );

    expect(fixLessonDraft).not.toHaveBeenCalled();
    expect(checkLessonQuality).toHaveBeenCalledOnce();

    const stored = foundRow(
      await db.query.lessons.findFirst({ columns: { spec: true }, where: { id: lesson.id } }),
    );

    expect(stored.spec).toMatchObject({
      screens: expect.arrayContaining([
        expect.objectContaining({
          activityTemplate: null,
          brief: "What temperature follows the rise?",
          kind: "check",
          visualKind: "none",
        }),
      ]),
    });

    await expect(
      db.query.lessonQualityDecisions.findFirst({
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

    mockDraft(written);

    vi.mocked(checkLessonQuality).mockResolvedValueOnce(
      review([{ fix: "Accept either direction", problem: "Rejects a valid move", screen: 5 }]),
    );

    mockFix({ changedScreens: [], lesson: written });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { review: false }, status: "published" },
    );

    expect(fixLessonDraft).toHaveBeenCalledOnce();
    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    const steps = await listSteps(lesson.id);

    expect(steps[5]?.kind).toBe("check");
    expect(steps).toHaveLength(7);
  });

  it("keeps a question for the skill when the plan only gave it an activity and the reviewer rejects the repair", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const spec = temperatureSpec();
    const written = writtenTemperatureLesson();

    spec.screens = spec.screens
      .filter((_, index) => [0, 1, 2, 4, 5].includes(index))
      .map((screen) => (screen.kind === "activity" ? { ...screen, kind: "application" } : screen));

    await db.update(tables.lessons).set({ spec }).where(eq(tables.lessons.id, lesson.id));

    const draft = {
      ...written,
      screens: written.screens.filter((_, index) => [0, 1, 2, 4, 5, 7].includes(index)),
    };

    const practice = draft.screens[4];

    if (practice?.kind !== "activity") {
      throw new Error("Expected the practice.");
    }

    mockDraft(draft);

    mockFix({
      changedScreens: [4],
      lesson: withScreen(draft, 4, {
        ...practice,
        content: practice.content.replace("Show the rise", "Track the rise"),
      }),
    });

    vi.mocked(checkLessonQuality).mockResolvedValue(
      review([{ fix: "Change the case", problem: "The tool gives away the result", screen: 4 }]),
    );

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { check: { review: false }, status: "published", stepCount: 5 },
    );

    expect(vi.mocked(writeLessonDraft).mock.calls[0]?.[0].spec.screens.at(-1)).toMatchObject({
      activityTemplate: null,
      kind: "check",
      skills: [0],
    });

    expect(fixLessonDraft).toHaveBeenCalledOnce();
    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    const steps = await listSteps(lesson.id);

    expect(steps.at(-1)).toMatchObject({
      content: { question: "What will the thermometer show?" },
      kind: "check",
    });

    await expect(
      db.query.lessonQualityDecisions.findFirst({
        where: { lessonId: lesson.id, phase: "practiceLoss" },
      }),
    ).resolves.toMatchObject({
      blocking: [expect.objectContaining({ reason: "review", screen: 4 })],
    });
  });

  it("repairs an instruction for a discarded diagram in the same call as the broken practice", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();
    const spec = temperatureSpec();

    spec.screens = spec.screens.map((screen, index) =>
      index === 4
        ? { ...screen, activityTemplate: "processOrder", visualKind: "template" }
        : screen,
    );

    await db.update(tables.lessons).set({ spec }).where(eq(tables.lessons.id, lesson.id));

    const written = writtenTemperatureLesson();

    const diagram = {
      ...explanation("Rearrange the steps."),
      explore: { content: JSON.stringify({ fields: { steps: [] } }), template: "processOrder" },
    } as WrittenScreen;

    mockDraft(
      withScreen(withScreen(written, 4, diagram), 5, {
        content: "{}",
        kind: "activity",
        template: "numberLine",
      }),
    );

    mockFix({ changedScreens: [4, 5], lesson: written });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { status: "published" },
    );

    expect(fixLessonDraft).toHaveBeenCalledOnce();

    expect(vi.mocked(fixLessonDraft).mock.calls[0]?.[0].problems).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ problem: expect.stringContaining("fields.steps"), screen: 4 }),
        expect.objectContaining({ screen: 5 }),
      ]),
    );

    const stored = foundRow(
      await db.query.lessons.findFirst({ columns: { spec: true }, where: { id: lesson.id } }),
    );

    expect(stored.spec).toMatchObject({
      screens: expect.arrayContaining([
        expect.objectContaining({
          activityTemplate: null,
          brief: expect.stringContaining("Zero is just"),
          visualKind: "none",
        }),
      ]),
    });
  });

  it("blocks a dangling instruction found while reviewing the remaining lesson", async () => {
    const { lesson, workflowRunId } = await createClaimedLesson();

    const broken = withScreen(
      withScreen(writtenTemperatureLesson(), 4, explanation("Move the dot to zero.")),
      5,
      { content: "{}", kind: "activity", template: "numberLine" },
    );

    mockDraft(broken);
    mockFix({ changedScreens: [], lesson: broken });

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review())
      .mockResolvedValueOnce(
        review([{ fix: "Explain without the dot", problem: "No dot to move", screen: 4 }]),
      );

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { status: "heldBack" },
    );

    expect(fixLessonDraft).toHaveBeenCalledOnce();
    await expect(listSteps(lesson.id)).resolves.toStrictEqual([]);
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
      db.query.lessonQualityDecisions
        .findFirst({ where: { lessonId: lesson.id, phase: "codeCheck" } })
        .then(foundRow),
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

    await db.insert(tables.learnerSayings).values([
      { source: "settings", text: "Use football examples", userId: user.id },
      { goalId: goal.id, source: "settings", text: "Use tables", userId: user.id },
      { goalId: other.id, source: "settings", text: "Use charts", userId: user.id },
      { removedAt: new Date(), source: "settings", text: "Use cooking examples", userId: user.id },
    ]);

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

    await db
      .update(tables.lessons)
      .set({ contentRunId: null, contentStatus: "failed" })
      .where(eq(tables.lessons.id, lesson.id));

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
      await db
        .update(tables.lessons)
        .set({ contentRunId: randomUUID() })
        .where(eq(tables.lessons.id, lesson.id));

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
