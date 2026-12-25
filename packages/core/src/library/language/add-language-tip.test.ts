import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { generateLanguageLessonTip } from "@zoonk/ai/tasks/language/language-lesson-tip";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import {
  approve,
  proposeFix,
  signInProposer,
  skilledLanguageLesson,
} from "../../content-fixes/_test-utils/content-fix-steps";
import { proposeContentFix } from "../../content-fixes/propose-content-fix";
import { readLessonActivitiesJob } from "../../staff/lesson-activities";
import { readLessonActivitiesProposal } from "../../staff/lesson-activity-proposals";
import { advanceLessonActivity, finishLessonActivity } from "../../staff/lesson-activity-runs";
import {
  type LessonActivitiesDraftState,
  readLessonActivitiesSource,
} from "../lessons/add-lesson-activities";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { languageLessonDraft } from "./_test-utils/language-lesson-draft";
import { grammarTipText } from "./_utils/grammar-tip";

vi.mock(import("@zoonk/ai/tasks/language/language-lesson-tip"), async (original) => ({
  ...(await original()),
  generateLanguageLessonTip: vi.fn(),
}));

vi.mock(import("@zoonk/ai/tasks/language/language-lesson-check"), async (original) => ({
  ...(await original()),
  checkLanguageLesson: vi.fn(),
}));

const TIP = languageLessonDraft().tip;

const PREVIOUS = {
  text: "Use `How much is` to ask the price of one thing.",
  title: "Asking prices",
};

const BLANK = {
  answers: ["is"],
  distractors: ["are"],
  feedback: "Use is for one thing.",
  template: "How much [BLANK] the rent?",
};

const PROVENANCE = {
  costUsd: 0.01,
  generatedAt: "2026-12-01T00:00:00Z",
  latencyMs: 1,
  model: "test/model",
  promptVersion: "fixture",
  provider: "test",
  requestedModel: "test/model",
  runId: "fixture",
  usage: {},
};

function modelResult<TData>(data: TData) {
  return { data, provenance: PROVENANCE, systemPrompt: "", usage: {} as never, userPrompt: "" };
}

async function legacyLesson() {
  const [{ lesson, skill, steps, sentence }, source] = await Promise.all([
    skilledLanguageLesson(),
    sourceFixture(),
  ]);

  const [screen] = await Promise.all([
    libraryStepFixture({
      content: PREVIOUS,
      lessonId: lesson.id,
      position: steps.length,
      skillId: skill.id,
      sourceId: source.id,
      sourcePage: 2,
    }),
    libraryStepFixture({
      content: BLANK,
      kind: "fillBlank",
      lessonId: lesson.id,
      position: steps.length + 1,
      skillId: skill.id,
    }),
  ]);

  return { lesson, screen, sentence, skill, source, steps };
}

function start(lessonId: string) {
  return advanceLessonActivity({ costUsd: 0, kind: "tip", lessonId, stage: "start" });
}

async function draft(lessonId: string) {
  let state = await start(lessonId);

  while (state.stage !== "done") {
    // oxlint-disable-next-line no-await-in-loop -- Each stage needs the previous result.
    state = await advanceLessonActivity(state);
  }

  return state;
}

async function recordJob(state: Extract<LessonActivitiesDraftState, { stage: "done" }>) {
  const user = await signInProposer();

  const job = foundRow(
    await db
      .insert(tables.staffJobs)
      .values({ endedAt: new Date(), key: `tip:${state.lessonId}`, proposerId: user.id })
      .returning(),
  );

  await db
    .insert(tables.staffJobItems)
    .values({ jobId: job.id, position: 0, targetId: state.lessonId });

  await finishLessonActivity({ jobId: job.id, state });
  return job.id;
}

describe("drafting a tip for a published lesson", () => {
  it("rewrites the tip screen in place and replays only the same draft kind and source", async () => {
    const { lesson, screen, sentence, skill, source, steps } = await legacyLesson();

    const before = await db.query.steps.findMany({
      columns: { id: true, version: true },
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id, ...CURRENT_STEPS },
    });

    const activitiesKey = await readLessonActivitiesSource(lesson.id);

    if (!activitiesKey) {
      throw new Error("Expected an activity draft key for this language lesson.");
    }

    await db
      .insert(tables.lessonActivityDrafts)
      .values({
        base: activitiesKey,
        draft: { lessonId: lesson.id, reason: "Prior activity draft.", status: "skipped" },
        lessonId: lesson.id,
      });

    vi.mocked(generateLanguageLessonTip).mockResolvedValueOnce(modelResult({ tip: TIP }));
    vi.mocked(checkLanguageLesson).mockResolvedValueOnce(modelResult({ issues: [] }));

    const result = await draft(lesson.id);

    expect(result).toMatchObject({ costUsd: 0.02, outcome: { status: "drafted" } });
    expect(result.key).not.toBe(activitiesKey);

    expect(generateLanguageLessonTip).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: { contentScope: "shared" },
        lesson: {
          practice: [{ answer: "is", template: BLANK.template }],
          sentences: [{ sentence: sentence.sentence, translation: "Quanto é o aluguel?" }],
          tip: PREVIOUS,
          words: [{ translation: "aluguel", word: "rent" }],
        },
      }),
    );

    const reviewed = vi.mocked(checkLanguageLesson).mock.calls[0]?.[0].screens;

    expect(reviewed?.map(({ kind }) => kind)).toStrictEqual([
      ...steps.map(({ kind }) => kind),
      "explanation",

      "fillBlank",
    ]);

    expect(reviewed?.[steps.length]?.content).toMatchObject({ steps: expect.any(Array) });
    expect(reviewed?.[steps.length]?.content).not.toHaveProperty("text");

    const jobId = await recordJob(result);

    await expect(start(lesson.id)).resolves.toMatchObject({
      costUsd: 0,
      outcome: result.outcome,
      stage: "done",
    });

    const page = await readLessonActivitiesProposal({ jobId, page: 1 });

    if (page.status !== "ready") {
      throw new Error(JSON.stringify(page));
    }

    const sample = page.proposal;

    expect(sample.fixes).toMatchObject([
      {
        changes: [
          {
            id: screen.id,
            model: "Step",
            set: {
              content: {
                text: expect.stringContaining("1. "),
                tip: { language: "en" },
                title: TIP.title,
              },
            },
          },
        ],
      },
    ]);

    expect(sample.fixes[0]?.changes).toHaveLength(1);

    await expect(proposeContentFix(sample, { check: true })).resolves.toMatchObject({
      fixes: [{ media: [] }],
      status: "checked",
    });

    const fix = await proposeFix(sample);
    const { key } = await signInStaffWithPasskey();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const live = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id, ...CURRENT_STEPS },
    });

    expect(live.map(({ content, kind }) => ({ content, kind }))).toStrictEqual([
      ...steps.map(({ content, kind }) => ({ content, kind })),
      {
        content: expect.objectContaining({
          text: expect.stringContaining("1. "),
          tip: expect.any(Object),
        }),
        kind: "explanation",
      },

      { content: BLANK, kind: "fillBlank" },
    ]);

    expect(live[steps.length]).toMatchObject({
      skillId: skill.id,
      sourceId: source.id,
      sourcePage: 2,
    });

    expect(live.map(({ id, version }) => ({ id, version }))).toStrictEqual(before);

    await signInProposer();

    await expect(readLessonActivitiesProposal({ jobId, page: 1 })).resolves.toMatchObject({
      proposal: { fixes: [] },
      stale: [lesson.id],
    });

    await expect(start(lesson.id)).resolves.toMatchObject({
      outcome: { reason: "Already has a tip written as steps.", status: "skipped" },
      stage: "done",
    });
  });

  it("names a draft as stale when a vocabulary row changed in place", async () => {
    const { lesson, sentence } = await legacyLesson();

    vi.mocked(generateLanguageLessonTip).mockResolvedValueOnce(modelResult({ tip: TIP }));
    vi.mocked(checkLanguageLesson).mockResolvedValueOnce(modelResult({ issues: [] }));

    const completed = await draft(lesson.id);
    const jobId = await recordJob(completed);

    await db
      .update(tables.lessonSentences)
      .set({ translation: "Quanto custa o aluguel?" })
      .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

    await expect(readLessonActivitiesProposal({ jobId, page: 1 })).resolves.toMatchObject({
      proposal: { fixes: [] },
      stale: [lesson.id],
    });

    await expect(start(lesson.id)).resolves.toMatchObject({ stage: "tipWrite" });
  });

  it("saves a check's findings on a skipped draft and keeps the old tip", async () => {
    const { lesson, screen } = await legacyLesson();
    vi.mocked(generateLanguageLessonTip).mockResolvedValueOnce(modelResult({ tip: TIP }));

    vi.mocked(checkLanguageLesson).mockResolvedValueOnce(
      modelResult({
        issues: [
          {
            fix: "Show one thing.",
            problem: "The example uses two things.",
            screen: screen.position,
          },
        ],
      }),
    );

    const jobId = await recordJob(await draft(lesson.id));

    await expect(readLessonActivitiesJob({ jobId })).resolves.toMatchObject({
      job: { kind: "tip", proposals: 0 },
      skipped: [
        {
          findings: [
            { problem: "The example uses two things. Fix: Show one thing.", stepId: screen.id },
          ],
          lessonId: lesson.id,
          reason: "The check flagged the new tip.",
        },
      ],
    });

    await expect(db.query.steps.findFirst({ where: { id: screen.id } })).resolves.toMatchObject({
      content: PREVIOUS,
      retiredAt: null,
    });

    await expect(start(lesson.id)).resolves.toMatchObject({ stage: "tipWrite" });
  });

  it("checks the mistake's script before calling the reviewer", async () => {
    const lesson = await libraryLessonFixture({ contentStatus: "completed", targetLanguage: "sr" });
    await libraryStepFixture({ lessonId: lesson.id });

    vi.mocked(generateLanguageLessonTip).mockResolvedValueOnce(
      modelResult({
        tip: {
          steps: [
            {
              marks: [],
              mistake: "Ovo je greška",
              romanization: null,
              sentence: "Ово је тачно",
              text: "Use this form.",
              translation: "This is correct",
            },
          ],
          title: "This form",
        },
      }),
    );

    const result = await draft(lesson.id);

    expect(result).toMatchObject({
      costUsd: 0.01,
      outcome: { reason: expect.stringContaining("Latin letters"), status: "skipped" },
    });

    expect(checkLanguageLesson).not.toHaveBeenCalled();

    await recordJob(result);

    await expect(start(lesson.id)).resolves.toMatchObject({ stage: "tipWrite" });
  });

  it.each([
    { attrs: { targetLanguage: null }, reason: "Not a language lesson.", written: true },
    { attrs: { identityKey: "alphabet:tip-test" }, reason: "An alphabet lesson.", written: true },
    { attrs: { contentStatus: "pending" as const }, reason: "Not written yet.", written: false },
    { attrs: {}, reason: "Has no readable explanation screen.", written: true },
  ])("skips $reason without model calls", async ({ attrs, reason, written }) => {
    const lesson = await libraryLessonFixture({
      contentStatus: "completed",
      targetLanguage: "en",
      ...attrs,
    });

    if (written) {
      await libraryStepFixture({
        content: { ideas: [{ text: "A summary." }] },
        kind: "summary",
        lessonId: lesson.id,
      });
    }

    await expect(start(lesson.id)).resolves.toMatchObject({
      outcome: { reason, status: "skipped" },
      stage: "done",
    });

    expect(generateLanguageLessonTip).not.toHaveBeenCalled();
  });
});

describe("fixing an explanation with steps", () => {
  it("refuses a text-only change and derives the text when the steps change", async () => {
    const lesson = await libraryLessonFixture({ contentStatus: "completed", targetLanguage: "en" });

    const tip = {
      language: "en",
      steps: [{ parts: [{ text: "How much is the rent?" }], text: "Ask the price." }],
    };

    const screen = await libraryStepFixture({
      content: { text: grammarTipText(tip), tip, title: "Prices" },
      lessonId: lesson.id,
    });

    await signInProposer();

    function change(content: object) {
      return {
        changes: [{ id: screen.id, model: "Step", set: { content } }],
        reason: "Clarify the rule.",
      };
    }

    await expect(
      proposeContentFix(change({ text: "Staff-entered text", tip, title: "Prices" }), {
        check: true,
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("Edit the tip's steps"),
      status: "invalid",
    });

    const changedTip = {
      ...tip,
      steps: [{ parts: [{ text: "How much is the ticket?" }], text: "Ask about one price." }],
    };

    const fix = await proposeFix(
      change({ text: "Staff-entered text", tip: changedTip, title: "Prices" }),
    );

    const { key } = await signInStaffWithPasskey();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(db.query.steps.findFirst({ where: { id: screen.id } })).resolves.toMatchObject({
      content: { text: grammarTipText(changedTip), tip: changedTip },
    });
  });

  it.each([
    { reason: "non-empty sentence", steps: [{ parts: [{ text: "   " }], text: "Ask the price." }] },
    {
      reason: "at most one mistake",
      steps: [
        {
          mistake: "How much are the rent?",
          parts: [{ text: "How much is the rent?" }],
          text: "Ask the price.",
        },
        {
          mistake: "How much are dinner?",
          parts: [{ text: "How much is dinner?" }],
          text: "Ask about dinner.",
        },
      ],
    },
  ])("refuses tip steps without a valid $reason", async ({ reason, steps }) => {
    const { lesson } = await legacyLesson();
    await signInProposer();

    await expect(
      proposeContentFix(
        {
          changes: [
            {
              id: lesson.id,
              model: "Lesson",
              setScreens: {
                screens: [
                  {
                    content: {
                      text: "Ask about one price",
                      tip: { language: "en", steps },
                      title: "Prices",
                    },
                    kind: "explanation",
                  },
                ],
                version: 1,
              },
            },
          ],
          reason: "Clarify the rule.",
        },
        { check: true },
      ),
    ).resolves.toMatchObject({ message: expect.stringContaining(reason), status: "invalid" });
  });
});
