import { randomUUID } from "node:crypto";
import { findExamDate } from "@zoonk/ai/tasks/goals/find-exam-date";
import { namesOwnMaterial } from "@zoonk/ai/tasks/goals/own-material";
import { type GoalUnderstanding, understandGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { classifyUnsafePrompt } from "@zoonk/ai/tasks/identity/unsafe-prompt";
import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { buildExamIdentityKey } from "@zoonk/core/library/exams/exam-identity";
import { db, foundRow } from "@zoonk/db";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { EMPTY_BLUEPRINT_CONTENT } from "../../../../../packages/core/src/library/exams/empty-blueprint-content";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { levelTestBankWorkflow } from "../language/level-test-bank-workflow";
import { goalUnderstandingWorkflow } from "./goal-understanding-workflow";

const LEARN: GoalUnderstanding = {
  goals: [
    {
      countryDependent: false,
      kind: "learn",
      subject: "Welding",
      subjectIsDiscipline: true,
      title: "Learn to weld",
    },
  ],
  route: "goals",
};

function mockModels({
  understanding = LEARN,
  unsafe = false,
}: { unsafe?: boolean; understanding?: GoalUnderstanding } = {}) {
  vi.mocked(understandGoal).mockResolvedValue(
    taskResult(understanding, { model: "openai/gpt-6-luna" }),
  );

  vi.mocked(classifyUnsafePrompt).mockResolvedValue({ unsafe } as never);
}

async function createDraft(
  attrs: {
    prompt?: string;
    status?: "failed" | "understanding" | "understood";
    userId?: string;
  } = {},
) {
  const user = attrs.userId ? { id: attrs.userId } : await userFixture();

  return onboardingDraftFixture({
    prompt: attrs.prompt ?? `learn to weld ${randomUUID()}`,
    status: attrs.status ?? "understanding",
    timeZone: "America/Sao_Paulo",
    userId: user.id,
  });
}

async function storedExam(examName: string, { label = "Day 1", language = "en" } = {}) {
  const source = await sourceFixture({ title: "Official notice" });
  const citation = { passage: "The exam takes place on", sourceId: source.id };

  const blueprint = await examBlueprintFixture({
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      dates: [{ citation, date: "2099-11-08", kind: "exam", label, startTime: null }],
      year: 2099,
    },
    identityKey: buildExamIdentityKey({ country: "BR", name: examName, ownerId: null, role: null }),
    language,
    name: examName,
  });

  return { blueprint, source };
}

/** A certificate whose notice is stored in the language it tests, for a learner who reads English. */
async function spanishCertificate() {
  const examName = `Diploma de Español ${randomUUID()}`;
  const { blueprint } = await storedExam(examName, { label: "Día 1", language: "es" });

  mockModels({
    understanding: {
      goals: [
        {
          countryDependent: false,
          examName,
          examYear: 2099,
          kind: "exam",
          subject: "Spanish",
          subjectIsDiscipline: false,
          targetLanguage: "es",
          title: "Pass it",
        },
      ],
      route: "goals",
    },
  });

  vi.mocked(decideExamIdentity).mockResolvedValue({ id: blueprint.id, probability: 1 });

  const draft = await createDraft({ prompt: `pass the Spanish diploma in 2099 ${randomUUID()}` });

  return { blueprint, draft, examName };
}

function readCard(draftId: string) {
  return db.query.onboardingDrafts.findFirst({ where: { id: draftId } }).then(foundRow);
}

describe(goalUnderstandingWorkflow, () => {
  it("reads the words, keeps the card on the draft and says each step", async () => {
    mockModels();
    const draft = await createDraft();

    await expect(goalUnderstandingWorkflow({ draftId: draft.id })).resolves.toStrictEqual({
      draftId: draft.id,
      status: "understood",
    });

    expect(understandGoal).toHaveBeenCalledWith(
      expect.objectContaining({ goal: draft.prompt, language: "en" }),
    );

    const stored = foundRow(await db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }));

    expect(stored).toMatchObject({
      runId: "test-run-id",
      status: "understood",
      understanding: {
        goals: [
          {
            draft: {
              details: { answered: [], onboardingId: draft.id, subject: "Welding" },
              kind: "learn",
              title: "Learn to weld",
            },
          },
        ],
        status: "goals",
      },
    });

    const cached = await db.query.goalUnderstandings.findFirst({
      where: {
        language: "en",
        normalizedPrompt: normalizeString(draft.prompt),
        userId: draft.userId,
      },
    });

    expect(cached).toMatchObject({ model: "openai/gpt-6-luna", result: LEARN });

    expect(getStreamedEvents()).toStrictEqual([
      { entityId: draft.id, status: "started", step: "readGoal" },
      { entityId: draft.id, status: "completed", step: "understandingReady" },
    ]);

    expect(start).not.toHaveBeenCalled();
  });

  it("checks the exam's dates only for words that name an exam", async () => {
    mockModels({
      understanding: {
        goals: [
          {
            countryDependent: false,
            examName: "IELTS",
            kind: "exam",
            subject: "English",
            subjectIsDiscipline: false,
            targetDate: "2027-05-03",
            title: "Pass the IELTS",
          },
        ],
        route: "goals",
      },
    });

    const draft = await createDraft({ prompt: `pass the IELTS ${randomUUID()}` });

    await goalUnderstandingWorkflow({ draftId: draft.id });

    expect(getStreamedEvents()).toStrictEqual([
      { entityId: draft.id, status: "started", step: "readGoal" },
      { entityId: draft.id, status: "started", step: "findExamDates" },
      { entityId: draft.id, status: "completed", step: "understandingReady" },
    ]);

    expect(findExamDate).not.toHaveBeenCalled();
  });

  it("reuses words read today, checks the unknown-country exam and keeps the reading's age", async () => {
    const user = await userFixture();
    const examName = `Test Exam ${randomUUID()}`;
    const prompt = `pass the exam in 2099 ${randomUUID()}`;

    const [{ blueprint, source }, kept] = await Promise.all([
      storedExam(examName),
      goalUnderstandingFixture({
        goal: prompt,
        result: {
          goals: [
            {
              countryDependent: false,
              examName,
              examYear: 2099,
              kind: "exam",
              subject: examName,
              subjectIsDiscipline: false,
              title: "Pass it",
            },
          ],
          route: "goals",
        },
        userId: user.id,
      }),
    ]);

    vi.mocked(decideExamIdentity).mockResolvedValue({ id: blueprint.id, probability: 1 });

    const draft = await createDraft({ prompt, userId: user.id });

    await expect(goalUnderstandingWorkflow({ draftId: draft.id })).resolves.toMatchObject({
      status: "understood",
    });

    expect(understandGoal).not.toHaveBeenCalled();
    expect(classifyUnsafePrompt).not.toHaveBeenCalled();

    expect(decideExamIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ request: expect.objectContaining({ country: null }) }),
    );

    expect(findExamDate).not.toHaveBeenCalled();

    await expect(readCard(draft.id)).resolves.toMatchObject({
      status: "understood",
      understanding: {
        goals: [
          {
            draft: { examBlueprintId: blueprint.id },
            examDates: [
              {
                date: "2099-11-08",
                estimated: false,
                label: "Day 1",
                registrationClosed: false,
                sitting: 0,
                source: { title: "Official notice", url: source.url },
              },
            ],
          },
        ],
      },
    });

    await expect(
      db.query.goalUnderstandings.findFirst({ where: { id: kept.id } }).then(foundRow),
    ).resolves.toMatchObject({ generatedAt: kept.generatedAt, model: "test" });

    expect(getStreamedEvents()).toStrictEqual([
      { entityId: draft.id, status: "started", step: "readGoal" },
      { entityId: draft.id, status: "started", step: "findExamDates" },
      { entityId: draft.id, status: "completed", step: "understandingReady" },
    ]);
  });

  it("writes a stored exam's text in the learner's language before the card shows it", async () => {
    const { blueprint, draft, examName } = await spanishCertificate();

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) =>
      taskResult({ words: Object.fromEntries(lines.map(({ text }) => [text, `EN: ${text}`])) }),
    );

    await goalUnderstandingWorkflow({ draftId: draft.id });

    expect(translateExamWords).toHaveBeenCalledWith(
      expect.objectContaining({ language: "en", serviceTier: "priority", testedLanguage: null }),
    );

    await expect(readCard(draft.id)).resolves.toMatchObject({
      status: "understood",
      understanding: {
        goals: [
          {
            draft: { examBlueprintId: blueprint.id },
            examDates: [{ date: "2099-11-08", label: "EN: Día 1" }],
          },
        ],
      },
    });

    await expect(
      db.query.examBlueprintWords
        .findFirst({ where: { examBlueprintId: blueprint.id } })
        .then(foundRow),
    ).resolves.toMatchObject({
      language: "en",
      words: { "Día 1": "EN: Día 1", [examName]: `EN: ${examName}` },
    });
  });

  it("completes the card without the stored exam when its words can't be written", async () => {
    const { blueprint, draft } = await spanishCertificate();

    vi.mocked(translateExamWords).mockRejectedValue(new Error("Translation unavailable"));

    await expect(goalUnderstandingWorkflow({ draftId: draft.id })).resolves.toMatchObject({
      status: "understood",
    });

    const card = await readCard(draft.id);

    expect(card.status).toBe("understood");
    expect(JSON.stringify(card.understanding)).not.toContain(blueprint.id);
    expect(JSON.stringify(card.understanding)).not.toContain("Día 1");
  });

  it("starts writing a language goal's level test once the card is ready", async () => {
    mockModels({
      understanding: {
        goals: [
          {
            countryDependent: false,
            kind: "language",
            subject: "Japanese",
            subjectIsDiscipline: false,
            targetLanguage: "ja",
            title: "Speak Japanese",
          },
        ],
        route: "goals",
      },
    });

    const draft = await createDraft();

    await goalUnderstandingWorkflow({ draftId: draft.id });

    expect(start).toHaveBeenCalledExactlyOnceWith(
      levelTestBankWorkflow,
      [{ analytics: { distinctId: draft.userId }, pair: { language: "en", targetLanguage: "ja" } }],
      { hook: { token: "level-test-bank:en:ja" } },
    );

    expect(getStreamedEvents().at(-1)).toStrictEqual({
      entityId: draft.id,
      status: "completed",
      step: "understandingReady",
    });
  });

  it("keeps the card when the level test can't start", async () => {
    vi.mocked(start).mockRejectedValueOnce(new Error("The queue is down"));

    mockModels({
      understanding: {
        goals: [
          {
            countryDependent: false,
            kind: "language",
            subject: "Korean",
            subjectIsDiscipline: false,
            targetLanguage: "ko",
            title: "Learn Korean",
          },
        ],
        route: "goals",
      },
    });

    const draft = await createDraft();

    await expect(goalUnderstandingWorkflow({ draftId: draft.id })).resolves.toMatchObject({
      status: "understood",
    });

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "understood" });
  });

  it("offers to add the material the words name, and again when they're typed again", async () => {
    mockModels();
    vi.mocked(namesOwnMaterial).mockResolvedValue({ ownMaterial: true } as never);
    const draft = await createDraft();
    await goalUnderstandingWorkflow({ draftId: draft.id });

    const again = await createDraft({ prompt: draft.prompt, userId: draft.userId });
    await goalUnderstandingWorkflow({ draftId: again.id });

    expect(understandGoal).toHaveBeenCalledOnce();

    for (const id of [draft.id, again.id]) {
      // oxlint-disable-next-line no-await-in-loop -- Two reads.
      await expect(readCard(id)).resolves.toMatchObject({
        understanding: { offersMaterial: true, status: "goals" },
      });
    }
  });

  it("offers no material to a goal whose plan wouldn't follow it", async () => {
    const language: GoalUnderstanding = {
      goals: [
        {
          countryDependent: false,
          kind: "language",
          subject: "Italian",
          subjectIsDiscipline: false,
          targetLanguage: "it",
          title: "Learn Italian",
        },
      ],
      route: "goals",
    };

    mockModels({ understanding: language });
    vi.mocked(namesOwnMaterial).mockResolvedValue({ ownMaterial: true } as never);
    const draft = await createDraft();
    await goalUnderstandingWorkflow({ draftId: draft.id });

    const { understanding } = await readCard(draft.id);

    expect(understanding).not.toHaveProperty("offersMaterial");
  });

  it("declines what the unsafe check declines, and keeps that for the same words", async () => {
    mockModels({ unsafe: true });
    const draft = await createDraft();

    await goalUnderstandingWorkflow({ draftId: draft.id });

    await expect(readCard(draft.id)).resolves.toMatchObject({
      status: "understood",
      understanding: { status: "unsafe" },
    });

    await expect(
      db.query.goalUnderstandings
        .findFirst({
          where: {
            language: "en",
            normalizedPrompt: normalizeString(draft.prompt),
            userId: draft.userId,
          },
        })
        .then(foundRow),
    ).resolves.toMatchObject({ result: { route: "unsafe" } });
  });

  it("marks the draft failed and says so when the words can't be read", async () => {
    vi.mocked(understandGoal).mockRejectedValue(new Error("The model is down"));
    vi.mocked(classifyUnsafePrompt).mockResolvedValue({ unsafe: false } as never);

    const draft = await createDraft();

    await expect(goalUnderstandingWorkflow({ draftId: draft.id })).rejects.toThrow(
      "The model is down",
    );

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }).then(foundRow),
    ).resolves.toMatchObject({ runId: "test-run-id", status: "failed", understanding: null });

    expect(getStreamedEvents()).toContainEqual({
      entityId: draft.id,
      reason: "aiGenerationFailed",
      status: "error",
      step: "workflowError",
    });
  });

  it("doesn't read a draft that's already understood again", async () => {
    mockModels();
    const draft = await createDraft({ status: "understood" });

    await expect(goalUnderstandingWorkflow({ draftId: draft.id })).resolves.toMatchObject({
      status: "understood",
    });

    expect(understandGoal).not.toHaveBeenCalled();

    expect(getStreamedEvents()).toStrictEqual([
      { entityId: draft.id, status: "completed", step: "understandingReady" },
    ]);
  });

  it("says a draft that's gone was not found", async () => {
    const draftId = randomUUID();

    await expect(goalUnderstandingWorkflow({ draftId })).resolves.toStrictEqual({
      draftId,
      status: "missing",
    });

    expect(getStreamedEvents()).toStrictEqual([
      { entityId: draftId, reason: "notFound", status: "error", step: "workflowError" },
    ]);
  });
});
