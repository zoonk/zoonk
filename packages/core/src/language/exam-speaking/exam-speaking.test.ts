import { randomUUID } from "node:crypto";
import { generateExamSpeakingCard } from "@zoonk/ai/tasks/language/exam-speaking-card";
import { drawExamSpeakingPhoto } from "@zoonk/ai/tasks/language/exam-speaking-photo";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { milestoneFixture } from "@zoonk/testing/fixtures/memory";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import {
  cleanupTestCalls,
  connectTestCall,
  testCallCompletionInput,
} from "../../_test-utils/connect-test-call";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { reviewRunsInline } from "../../_test-utils/review-runs";
import { mockConditionsSchema } from "../../exams/mocks/mock-contract";
import { listSpeakingPaperTasks, saveSpeakingPaper } from "../../exams/mocks/mock-speaking-paper";
import { listCurrentUserMilestones } from "../../milestones/list-milestones";
import { startWrittenCall, writeTestCall } from "../conversations/_test-utils/write-test-call";
import { completeLanguageConversation } from "../conversations/complete-language-conversation";
import { getLanguageConversation } from "../conversations/get-language-conversation";
import { findNextCallWriting } from "../conversations/prepare-language-calls";
import { startLanguageConversation } from "../conversations/start-language-conversation";
import { loadSpeakingPaper } from "./_utils/exam-speaking-setup";
import { getSpeakingSection } from "./get-speaking-section";
import { saveExamTask, writeExamTaskCard } from "./write-exam-speaking";

const PROVENANCE = {
  generatedAt: new Date().toISOString(),
  latencyMs: 1,
  model: "openai/gpt-6-luna",
  promptVersion: "v-test",
  provider: "openai",
  requestedModel: "openai/gpt-6-luna",
  runId: "run-test",
  usage: {},
};

const PHOTO_URL = "https://blob.test/library/speaking/photo.webp";

function writtenCard({ photos = 0 }: { photos?: number } = {}) {
  return {
    character: { name: "Lucía", place: "Sala de examen", role: "examinadora" },
    characterBrief: "Give the instruction, listen, then ask which proposal is best.",
    hints: ["Desde mi punto de vista…", "Por un lado…", "Me parece que…"],
    instructions: ["Lea las propuestas y valore al menos cuatro."],
    openingLine: "Buenos días. Puede empezar cuando quiera.",
    photos: Array.from({ length: photos }, (_, index) => ({
      alt: `Foto ${index + 1}`,
      scene: `A family at a train station, photo ${index + 1}`,
    })),
    prompts: ["Crear más carriles bici", "Cerrar el centro a los coches"],
    summary: "Valore as propostas e depois converse com a examinadora.",
    table: null,
    text: null,
  };
}

const TURNS = [
  { speaker: "character" as const, text: "Buenos días. Puede empezar cuando quiera." },
  { speaker: "learner" as const, text: "Creo que la mejor propuesta es crear más carriles bici." },
];

const COMPLETION = { spokenSeconds: 200, timeZone: "America/Sao_Paulo", turns: TURNS };

function gradeAt(band: number) {
  return vi
    .mocked(scoreSpeaking)
    .mockImplementation(async ({ criteria }) => ({
      data: {
        brief: false,
        criteria: criteria.map((criterion) => ({
          bandHigh: band,
          bandLow: band,
          criterion: criterion.key,
          evidence: "Você disse «crear más carriles bici».",
          tip: "Use «sin embargo».",
        })),
        focus: criteria[0]?.key ?? "",
        heard: true,
      },
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    }));
}

async function deleLearner({ plus = true, title = "DELE B2" } = {}) {
  const user = await userFixture();

  const [goal] = await Promise.all([
    goalFixture({
      details: { examName: "DELE", reason: "Preciso do DELE B2 para o mestrado" },
      kind: "exam",
      language: "pt",
      prompt: "Passar no DELE B2",
      targetLanguage: "es",
      title,
      userId: user.id,
    }),
    plus
      ? db
          .insert(tables.subscriptions)
          .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
          .returning()
          .then(foundRow)
      : null,
  ]);

  mockSession(user.id);
  return { goal, user };
}

async function startTask({ goalId, task }: { goalId: string; task: string }) {
  const started = await startWrittenCall({ goalId, kind: "examSpeaking", task });

  if (started.status !== "ready") {
    throw new Error(`Couldn't start: ${started.status}`);
  }

  return started.conversationId;
}

function createSpeakingSitting(goal: { id: string; userId: string }) {
  return db
    .insert(tables.mockExams)
    .values({
      conditions: {
        day: null,
        examQuestions: null,
        fullLength: true,
        partialCredit: "allOrNothing",
        purpose: "practice",
        reused: 0,
        scoring: "raw",
        sections: [
          {
            essays: [],
            itemIds: [],
            kind: "speaking",
            minutes: 20,
            name: "Expresión e interacción orales",
            questions: 0,
            routing: null,
          },
        ],
        shape: null,
        startTime: null,
        timeZone: null,
        timedOutSections: [],
        wrongPenalty: 0,
      },
      goalId: goal.id,
      sectionStartedAt: new Date(),
      startedAt: new Date(),
      userId: goal.userId,
    })
    .returning()
    .then(foundRow);
}

async function sitSpeakingPaper(goal: { id: string; userId: string }) {
  const mock = await createSpeakingSitting(goal);
  const writing = { kind: "speakingPaper", mockId: mock.id, userId: goal.userId } as const;
  await writeTestCall(writing);

  const sitting = foundRow(await db.query.mockExams.findFirst({ where: { id: mock.id } }));
  const sectionId = mockConditionsSchema.parse(sitting.conditions).sections[0]?.speakingSectionId;
  const read = await getSpeakingSection(sectionId ?? "");

  if (read.status !== "ready") {
    throw new Error(`Couldn't read the paper: ${read.status}`);
  }

  return { mockId: mock.id, section: read.section, writing };
}

/** A mock's paper adds up only once its sitting ends. */
function endSitting(mockId: string) {
  return db
    .update(tables.mockExams)
    .set({ finishedAt: new Date(), status: "finished" })
    .where(eq(tables.mockExams.id, mockId))
    .returning()
    .then(foundRow);
}

async function connect(conversationId: string) {
  const { setup } = await connectTestCall(conversationId);
  return setup;
}

async function readView(conversationId: string) {
  const result = await getLanguageConversation(conversationId);

  if (result.status !== "ready") {
    throw new Error("Expected the conversation");
  }

  return result.conversation;
}

describe("exam speaking tasks", () => {
  beforeEach(async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-10-13T12:00:00Z"));

    const photo = await sharp({
      create: { background: "#88aacc", channels: 3, height: 4, width: 6 },
    })
      .png()
      .toBuffer();

    vi.mocked(generateExamSpeakingCard).mockImplementation(async ({ task }) => ({
      data: writtenCard({ photos: task.stimulus === "photos" ? 1 : 0 }),
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    }));

    vi.mocked(drawExamSpeakingPhoto).mockResolvedValue({
      data: { image: { base64: "", mediaType: "image/png", uint8Array: new Uint8Array(photo) } },
      provenance: PROVENANCE,
    } as never);

    storeBlobUploads({ url: PHOTO_URL });
    gradeAt(2);
  });

  afterEach(cleanupTestCalls);

  it("asks for a task's card that isn't written, writing nothing and starting nothing", async () => {
    const { goal, user } = await deleLearner();

    await expect(
      startLanguageConversation({ goalId: goal.id, kind: "examSpeaking", task: "t1" }),
    ).resolves.toStrictEqual({
      status: "preparing",
      writing: { goalId: goal.id, kind: "examTask", task: "t1", userId: user.id },
    });

    expect(generateExamSpeakingCard).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("starts a task of a language goal on the paper of the exam it names, at its target", async () => {
    const user = await userFixture();

    const [goal] = await Promise.all([
      goalFixture({
        details: { targetLevel: "B1+" },
        kind: "language",
        language: "pt",
        prompt: "Quero conversar em francês com a família do meu marido e um dia fazer o DELF",
        targetLanguage: "fr",
        title: "Francês com a família",
        userId: user.id,
      }),
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
        .returning()
        .then(foundRow),
    ]);

    mockSession(user.id);
    const view = await readView(await startTask({ goalId: goal.id, task: "p1" }));

    expect(view.examTask).toMatchObject({ exam: "delf", level: "B1", number: 1, title: "DELF B1" });
  });

  it("draws a photo task's photos once and keeps them with its card", async () => {
    const { goal } = await deleLearner();
    const view = await readView(await startTask({ goalId: goal.id, task: "t2" }));

    expect(view.examTask?.card.photos).toStrictEqual([{ alt: "Foto 1", url: PHOTO_URL }]);

    expect(drawExamSpeakingPhoto).toHaveBeenCalledWith(
      expect.objectContaining({ scene: "A family at a train station, photo 1" }),
    );
  });

  it("comes with Plus: the free plan writes nothing and is told so", async () => {
    const { goal, user } = await deleLearner({ plus: false });
    await milestoneFixture({ key: "diamond", kind: "glasses", userId: user.id });

    await expect(listCurrentUserMilestones()).resolves.toMatchObject({
      milestones: {
        glasses: expect.arrayContaining([
          { glasses: "heart", opens: { kind: "examSpeaking" }, owned: false },
        ]),
        next: null,
      },
      status: "ready",
    });

    await expect(
      startLanguageConversation({ goalId: goal.id, kind: "examSpeaking", task: "t1" }),
    ).resolves.toStrictEqual({ status: "plusRequired" });

    expect(generateExamSpeakingCard).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("starts a task with any of today's call time left, and waits, unwritten, once none is", async () => {
    freezeClock();

    const { goal, user } = await deleLearner();

    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 1199, userId: user.id });

    await expect(startTask({ goalId: goal.id, task: "t1" })).resolves.toStrictEqual(
      expect.any(String),
    );

    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 1, userId: user.id });

    await expect(
      startLanguageConversation({ goalId: goal.id, kind: "examSpeaking", task: "t3" }),
    ).resolves.toMatchObject({ limit: { period: "day", tier: "plus" }, status: "limitReached" });

    expect(generateExamSpeakingCard).toHaveBeenCalledOnce();
  });

  it("asks for a task's next card once a try the learner spoke in ends, so only a first try waits", async () => {
    const { goal, user } = await deleLearner();
    const first = await startTask({ goalId: goal.id, task: "t1" });

    await connect(first);

    await completeLanguageConversation({
      conversationId: first,
      input: testCallCompletionInput(first, COMPLETION),
      runs: reviewRunsInline,
    });

    const next = await findNextCallWriting({ conversationId: first, userId: user.id });

    expect(next).toStrictEqual({ goalId: goal.id, kind: "examTask", task: "t1", userId: user.id });

    await writeTestCall(next ?? { goalId: goal.id, kind: "examTask", task: "t1", userId: user.id });
    const written = vi.mocked(generateExamSpeakingCard).mock.calls.length;
    const input = { goalId: goal.id, kind: "examSpeaking", task: "t1" } as const;
    const again = await startLanguageConversation(input);

    expect(again).toMatchObject({ status: "ready" });
    expect(again.status === "ready" && again.conversationId).not.toBe(first);
    expect(generateExamSpeakingCard).toHaveBeenCalledTimes(written);
  });

  it("refuses a task the paper doesn't have and a goal for another exam", async () => {
    const { goal } = await deleLearner();

    await expect(
      startLanguageConversation({ goalId: goal.id, kind: "examSpeaking", task: "t9" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const ielts = await goalFixture({
      kind: "exam",
      language: "pt",
      targetLanguage: "en",
      title: "IELTS",
      userId: goal.userId,
    });

    await expect(
      startLanguageConversation({ goalId: ielts.id, kind: "examSpeaking", task: "t1" }),
    ).resolves.toStrictEqual({ status: "notLanguage" });
  });

  it("grades a finished task on the exam's criteria for that task, with no objective check", async () => {
    const { goal, user } = await deleLearner();
    await milestoneFixture({ key: "diamond", kind: "glasses", userId: user.id });

    await expect(listCurrentUserMilestones()).resolves.toMatchObject({
      milestones: {
        glasses: expect.arrayContaining([
          { glasses: "heart", opens: { kind: "examSpeaking" }, owned: false },
        ]),
        next: "heart",
      },
      status: "ready",
    });

    const conversationId = await startTask({ goalId: goal.id, task: "t3" });
    await connect(conversationId);

    const completed = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    expect(completed).toMatchObject({ ceremony: { key: "heart" }, status: "completed" });

    await expect(
      db.query.milestones.findMany({
        columns: { key: true },
        where: { key: { in: ["goggles", "heart"] }, kind: "glasses", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ key: "heart" }]);

    expect(scoreSpeaking).toHaveBeenCalledWith(
      expect.objectContaining({
        exam: "dele",
        learnerLanguage: "pt",
        level: "B2",
        spokenSeconds: 200,
        task: expect.objectContaining({
          minutes: { max: 4, min: 3 },
          name: "Tarea 3: Opinar sobre los datos de una encuesta",
        }),
        title: "DELE B2",
        turns: TURNS,
      }),
    );

    const row = foundRow(
      await db.query.languageConversations.findFirst({ where: { id: conversationId } }),
    );

    expect(row).toMatchObject({
      feedback: {
        criteria: expect.arrayContaining([
          expect.objectContaining({ bandHigh: 2, bandLow: 2, criterion: "coherence" }),
        ]),
        focus: "coherence",
        heard: true,
        kind: "examSpeaking",
      },
      objectivesMet: ["Tarea 3: Opinar sobre los datos de una encuesta"],
      status: "completed",
    });

    await expect(
      db.query.learningEvents.findFirst({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ kind: "mock", seconds: 200 });
  });

  it("says where each estimate in a task's result stands against the exam's level", async () => {
    const ranges = [
      { bandHigh: 3, bandLow: 2 },
      { bandHigh: 2, bandLow: 1 },
    ];

    vi.mocked(scoreSpeaking).mockImplementation(async ({ criteria }) => ({
      data: {
        brief: false,
        criteria: criteria.map((criterion, index) => ({
          ...(ranges[index] ?? { bandHigh: 1, bandLow: 1 }),
          criterion: criterion.key,
          evidence: "Você disse «crear más carriles bici».",
          tip: "Use «sin embargo».",
        })),
        focus: criteria[0]?.key ?? "",
        heard: true,
      },
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    }));

    const { goal } = await deleLearner();
    const conversationId = await startTask({ goalId: goal.id, task: "t3" });
    await connect(conversationId);

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    const view = await readView(conversationId);

    expect(view.result?.feedback).toMatchObject({
      criteria: [
        {
          criterion: "coherence",
          estimate: { display: "band", high: 3, low: 2, max: 3 },
          standing: "at",
        },
        { criterion: "fluency", standing: "near" },
        { criterion: "accuracy", standing: "below" },
        { criterion: "range", standing: "below" },
        { criterion: "holistic", standing: "below" },
      ],
      kind: "examSpeaking",
    });
  });

  it("lists each task's last finished try with its estimates at the level, to open its result again", async () => {
    const { goal } = await deleLearner();

    const first = await startTask({ goalId: goal.id, task: "t3" });
    await connect(first);

    await completeLanguageConversation({
      conversationId: first,
      input: testCallCompletionInput(first, COMPLETION),
      runs: reviewRunsInline,
    });

    await db
      .update(tables.languageConversations)
      .set({ endedAt: new Date(Date.now() - 60_000) })
      .where(eq(tables.languageConversations.id, first));

    gradeAt(1);
    const second = await startTask({ goalId: goal.id, task: "t3" });
    await connect(second);

    await completeLanguageConversation({
      conversationId: second,
      input: testCallCompletionInput(second, COMPLETION),
      runs: reviewRunsInline,
    });

    const paper = await loadSpeakingPaper({ access: "open", goal });
    const byKey = new Map(paper?.tasks.map((task) => [task.key, task]));

    expect(byKey.get("t3")).toMatchObject({
      criteria: [
        { key: "coherence", name: "Coherencia" },
        { key: "fluency", name: "Fluidez" },
        { key: "accuracy", name: "Corrección" },
        { key: "range", name: "Alcance" },
        { key: "holistic", name: "Escala holística" },
      ],
      lastTry: { atLevel: 0, conversationId: second, nearLevel: 0, rated: 5 },
    });

    expect(byKey.get("t1")?.lastTry).toBeNull();
  });

  it("takes a card the learner opened and never called instead of writing another", async () => {
    const { goal } = await deleLearner();
    const first = await startTask({ goalId: goal.id, task: "t1" });

    await expect(startTask({ goalId: goal.id, task: "t1" })).resolves.toBe(first);
    expect(generateExamSpeakingCard).toHaveBeenCalledOnce();

    await connect(first);

    const [again, other] = await Promise.all([
      startTask({ goalId: goal.id, task: "t1" }),
      startTask({ goalId: goal.id, task: "t3" }),
    ]);

    expect(new Set([first, again, other]).size).toBe(3);
  });

  it("counts a graded task as speaking evidence at the exam's level, by its criteria", async () => {
    const { goal, user } = await deleLearner();

    vi.mocked(scoreSpeaking).mockImplementation(async ({ criteria }) => ({
      data: {
        brief: false,
        criteria: criteria.map((criterion) => ({
          bandHigh: criterion.key === "holistic" ? 1 : 2,
          bandLow: criterion.key === "holistic" ? 1 : 2,
          criterion: criterion.key,
          evidence: "",
          tip: "",
        })),
        focus: "holistic",
        heard: true,
      },
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    }));

    const conversationId = await startTask({ goalId: goal.id, task: "t1" });
    await connect(conversationId);

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    await expect(
      db.query.languageSkillLevels.findFirst({
        where: { language: "es", skill: "speaking", userId: user.id },
      }),
    ).resolves.toMatchObject({ windowCorrect: 4, windowTotal: 5 });
  });

  it("starts a whole paper as one section and adds up its official points once every task is graded and the sitting ends", async () => {
    const { goal } = await deleLearner();
    const { mockId, section } = await sitSpeakingPaper(goal);

    expect(section).toMatchObject({
      estimate: { complete: false, high: null, low: null, total: 25 },
      exam: "dele",
      level: "B2",
      pass: { kind: "group", min: 30, of: 50 },
      prepMinutes: 20,
      prepTasks: ["t1", "t2"],
    });

    expect(section.tasks.map((task) => [task.key, task.status])).toStrictEqual([
      ["t1", "ready"],
      ["t2", "ready"],
      ["t3", "ready"],
    ]);

    for (const task of section.tasks) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One learner can hold only one active voice session.
      await connect(task.conversationId);

      // oxlint-disable-next-line eslint/no-await-in-loop -- Finish this task before reserving the next learner session.
      await completeLanguageConversation({
        conversationId: task.conversationId,
        input: testCallCompletionInput(task.conversationId, COMPLETION),
        runs: reviewRunsInline,
      });
    }

    await expect(getSpeakingSection(section.id)).resolves.toMatchObject({
      section: { estimate: { complete: false, high: null, low: null, total: 25 } },
    });

    await endSitting(mockId);
    const finished = await getSpeakingSection(section.id);

    expect(finished).toMatchObject({
      section: { estimate: { complete: true, total: 25, typed: false } },
      status: "ready",
    });

    expect(finished.status === "ready" && finished.section.estimate.low).toBeCloseTo(16.67, 2);

    const view = await readView(section.tasks[0]?.conversationId ?? "");

    expect(view.examTask?.sectionId).toBe(section.id);
  });

  it("says when a typed task leaves the paper without points: typing shows nothing of the voice", async () => {
    const { goal } = await deleLearner();
    const { mockId, section } = await sitSpeakingPaper(goal);

    vi.mocked(scoreSpeaking).mockImplementation(async ({ criteria }) => ({
      data: {
        brief: false,
        criteria: criteria
          .filter((criterion) => !criterion.voiceOnly)
          .map((criterion) => ({
            bandHigh: 2,
            bandLow: 2,
            criterion: criterion.key,
            evidence: "Você escreveu «crear más carriles bici».",
            tip: "Use «sin embargo».",
          })),
        focus: criteria[0]?.key ?? "",
        heard: false,
      },
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    }));

    for (const task of section.tasks) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One learner can hold only one active voice session.
      await connect(task.conversationId);

      // oxlint-disable-next-line eslint/no-await-in-loop -- Finish this task before reserving the next learner session.
      await completeLanguageConversation({
        conversationId: task.conversationId,
        input: testCallCompletionInput(task.conversationId, { ...COMPLETION, spokenSeconds: 0 }),
        runs: reviewRunsInline,
      });
    }

    await endSitting(mockId);

    await expect(getSpeakingSection(section.id)).resolves.toMatchObject({
      section: { estimate: { complete: false, high: null, low: null, typed: true } },
      status: "ready",
    });
  });

  it("writes a task that continues an earlier one from that task's card", async () => {
    const { goal } = await deleLearner({ title: "DELE B1" });
    await sitSpeakingPaper(goal);

    expect(generateExamSpeakingCard).toHaveBeenCalledWith(
      expect.objectContaining({
        previous: expect.objectContaining({ task: "Tarea 1: Realizar una presentación breve" }),
        task: expect.objectContaining({ name: "Tarea 2: Participar en una conversación" }),
      }),
    );

    expect(generateExamSpeakingCard).toHaveBeenCalledWith(
      expect.objectContaining({
        previous: expect.objectContaining({
          photos: [expect.objectContaining({ scene: "A family at a train station, photo 1" })],
          task: "Tarea 3: Describir una fotografía y participar en una conversación",
        }),
        task: expect.objectContaining({ name: "Tarea 4: Diálogo en una situación simulada" }),
      }),
    );
  });

  it("keeps another learner's section from them", async () => {
    const { goal } = await deleLearner();
    const { section } = await sitSpeakingPaper(goal);
    const other = await userFixture();
    mockSession(other.id);

    await expect(getSpeakingSection(section.id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("saves a task's card once, even when its save runs again after the learner opened it", async () => {
    const { goal, user } = await deleLearner();
    const learner = { goalId: goal.id, task: "t1", userId: user.id };
    const draft = await writeExamTaskCard({ ...learner, previous: null });
    const written = { draft: draft ?? writtenCard(), photos: [] };
    const save = { ...learner, conversationId: randomUUID(), written };

    await saveExamTask(save);

    await db
      .update(tables.languageConversations)
      .set({ startedAt: new Date() })
      .where(eq(tables.languageConversations.id, save.conversationId));

    await saveExamTask(save);

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(1);
  });

  it("binds nothing when the goal's paper changed while its cards were written", async () => {
    const { goal, user } = await deleLearner();
    const mock = await createSpeakingSitting(goal);
    const sitting = { mockId: mock.id, userId: user.id };
    const plan = await listSpeakingPaperTasks(sitting);

    if (!plan) {
      throw new Error("Expected a paper to write");
    }

    const cards = await Promise.all(
      plan.tasks.map(async ({ key }) => {
        const draft = await writeExamTaskCard({
          ...sitting,
          goalId: goal.id,
          previous: null,
          task: key,
        });

        return { draft: draft ?? writtenCard(), photos: [], task: key };
      }),
    );

    await db.update(tables.goals).set({ title: "DELE B1" }).where(eq(tables.goals.id, goal.id));
    await saveSpeakingPaper({ ...sitting, cards, plan });

    const kept = foundRow(await db.query.mockExams.findFirst({ where: { id: mock.id } }));

    expect(
      mockConditionsSchema.parse(kept.conditions).sections[0]?.speakingSectionId,
    ).toBeUndefined();

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("binds a whole paper to its sitting once: writing it again adds nothing", async () => {
    const { goal, user } = await deleLearner();
    const { section, writing } = await sitSpeakingPaper(goal);
    const written = vi.mocked(generateExamSpeakingCard).mock.calls.length;

    await writeTestCall(writing);

    expect(generateExamSpeakingCard).toHaveBeenCalledTimes(written);

    await expect(
      db.$count(
        tables.languageConversations,
        matching.languageConversations({ sectionId: section.id, userId: user.id }),
      ),
    ).resolves.toBe(section.tasks.length);

    await expect(
      db.$count(
        tables.languageConversations,
        matching.languageConversations({ kind: "examSpeaking", userId: user.id }),
      ),
    ).resolves.toBe(section.tasks.length);
  });
});
