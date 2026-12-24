import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import {
  type LanguageLessonActivities,
  generateLanguageLesson,
  generateLanguageLessonActivities,
} from "@zoonk/ai/tasks/language/language-lesson";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { voicedClip } from "../../audio/_test-utils/clip-voice";
import { signInProposer } from "../../content-fixes/_test-utils/content-fix-steps";
import { proposeContentFix } from "../../content-fixes/propose-content-fix";
import { readLessonActivitiesJob, startLessonActivitiesJob } from "../../staff/lesson-activities";
import {
  claimNextLessonActivity,
  endLessonActivitiesJob,
  finishLessonActivity,
} from "../../staff/lesson-activity-runs";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { draftLessonActivities } from "../lessons/_test-utils/draft-lesson-activities";
import { readLessonActivitiesSource } from "../lessons/add-lesson-activities";
import {
  languageConversation,
  languageLessonDraft,
  languagePatternTable,
} from "./_test-utils/language-lesson-draft";
import { publishLanguageDraft } from "./_test-utils/publish-language-draft";
import { buildLanguageLessonSteps } from "./_utils/language-lesson-steps";
import { checkLanguageDraft } from "./add-language-activities";
import { writeLanguageLessonDraft } from "./write-language-lesson-content";

type Draft = ReturnType<typeof languageLessonDraft>;

const PROVENANCE = {
  generatedAt: new Date().toISOString(),
  latencyMs: 1,
  model: "openai/gpt-6.1-terra",
  promptVersion: "test-prompt",
  provider: "openai",
  requestedModel: "openai/gpt-6.1-terra",
  runId: "writer-run",
  usage: {},
};

function uniqueDraft(): Draft {
  const key = crypto.randomUUID();
  const draft = languageLessonDraft();
  const suffix = (text: string) => `${text} ${key}`;

  return {
    ...draft,
    sentences: draft.sentences.map((sentence) => ({
      ...sentence,
      sentence: suffix(sentence.sentence),
    })),
    words: draft.words.map((word) => ({
      ...word,
      distractors: word.distractors.map(suffix),
      word: suffix(word.word),
    })),
  };
}

async function publishedLesson(draft: Draft) {
  storeBlobUploads();

  vi.mocked(voiceClipWithModel).mockResolvedValue(
    voicedClip({ ...PROVENANCE, runId: "speech-run" }),
  );

  vi.mocked(generateLanguageLesson).mockResolvedValueOnce({
    data: draft,
    provenance: PROVENANCE,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({ language: "pt", targetLanguage: "en" }),
    skillFixture(),
    aiOrganizationFixture(),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
  const workflowRunId = crypto.randomUUID();
  await claimLibraryGeneration({ id: lesson.id, target: "lessonContent", workflowRunId });
  const written = await writeLanguageLessonDraft({ lessonId: lesson.id, workflowRunId });

  if (written.status !== "drafted") {
    throw new Error("Expected the fixture lesson to be drafted");
  }

  await publishLanguageDraft({ draft: written.draft, lessonId: lesson.id, workflowRunId });
  return lesson;
}

function mockActivities(data: LanguageLessonActivities) {
  vi.mocked(generateLanguageLessonActivities).mockResolvedValueOnce({
    data,
    provenance: { ...PROVENANCE, model: "test/activity-writer", runId: "activities-run" },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function mockCheck(issues: { problem: string; fix: string; screen: number | null }[]) {
  vi.mocked(checkLanguageLesson).mockResolvedValueOnce({
    data: { issues },
    provenance: { ...PROVENANCE, runId: "check-run" },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function screenWith(steps: readonly { content: unknown }[], text: string): number {
  return steps.findIndex((step) => JSON.stringify(step.content).includes(text));
}

function stepsOf(lessonId: string) {
  return db.query.steps.findMany({ orderBy: { position: "asc" }, where: { lessonId } });
}

async function expectProposable(result: Awaited<ReturnType<typeof draftLessonActivities>>) {
  if (!("setScreens" in result)) {
    throw new Error(`Expected a screen draft, got ${JSON.stringify(result)}`);
  }

  // oxlint-disable-next-line unicorn/prefer-structured-clone -- The staff command proposes the saved draft as JSON.
  const setScreens: typeof result.setScreens = JSON.parse(JSON.stringify(result.setScreens));
  await signInProposer();

  await expect(
    proposeContentFix(
      { changes: [{ id: result.lessonId, model: "Lesson", setScreens }], reason: result.reason },
      { check: true },
    ),
  ).resolves.toMatchObject({ status: "checked" });
}

describe(checkLanguageDraft, () => {
  it("adds both screens where a new lesson has them, keeps every published screen, and drafts once", async () => {
    const draft = uniqueDraft();
    const lesson = await publishedLesson(draft);
    const published = await stepsOf(lesson.id);

    const activities = {
      conversation: languageConversation(),
      patternTable: languagePatternTable(),
    };

    mockActivities(activities);
    mockCheck([]);

    const result = await draftLessonActivities({ lessonId: lesson.id });

    if (result.status !== "drafted" || !("setScreens" in result)) {
      throw new Error(`Expected a draft, got ${JSON.stringify(result)}`);
    }

    // oxlint-disable-next-line unicorn/prefer-structured-clone -- A replay and `staff fixes propose` both read the draft as JSON.
    const asJson: typeof result = JSON.parse(JSON.stringify(result));

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toStrictEqual(asJson);

    const saved = foundRow(
      await db.query.lessonActivityDrafts.findFirst({ where: { lessonId: lesson.id } }),
    );

    await expect(readLessonActivitiesSource(lesson.id)).resolves.toBe(saved.base);
    expect(result.setPlan).toBeUndefined();

    const newLesson = buildLanguageLessonSteps({
      content: { ...draft, ...activities },
      learnerLanguage: "pt",
      sentenceIds: [...draft.sentences.map((_, index) => String(index)), "first", "second"],
      targetLanguage: "en",
      wordIds: draft.words.map((_, index) => String(index)),
    });

    const kinds = result.setScreens.screens.map((screen) =>
      "id" in screen ? published.find(({ id }) => id === screen.id)?.kind : screen.kind,
    );

    expect(kinds).toStrictEqual(newLesson.map(({ kind }) => kind));

    expect(result.added.map(({ template }) => template)).toStrictEqual([
      "patternTable",
      "conversation",
      "conversation",
    ]);

    expect(result.added.map(({ screen }) => kinds[screen - 1])).toStrictEqual([
      "activity",
      "reply",
      "reply",
    ]);

    expect(result.setScreens.screens.filter((screen) => "id" in screen)).toStrictEqual(
      published.map(({ id }) => ({ id })),
    );

    expect(generateLanguageLessonActivities).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        lesson: expect.objectContaining({
          tip: expect.objectContaining({ title: draft.tip.title }),
          words: draft.words.map(({ translation, word }) => ({ translation, word })),
        }),
        targetLanguage: "en",
      }),
    );

    await expectProposable(result);
  });

  it("leaves out a screen the check flags and reports what it found on published ones", async () => {
    const lesson = await publishedLesson(uniqueDraft());
    const published = await stepsOf(lesson.id);
    const tip = published.findIndex(({ kind }) => kind === "explanation");

    mockActivities({ conversation: languageConversation(), patternTable: languagePatternTable() });

    mockCheck([
      { fix: "Use another word.", problem: "Bill doesn't follow rent here.", screen: tip + 1 },
      { fix: "Translate it.", problem: "The tip's example is wrong.", screen: tip },
    ]);

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toMatchObject({
      added: [
        { screen: expect.any(Number), template: "conversation" },
        { screen: expect.any(Number), template: "conversation" },
      ],
      dropped: [
        "The check flagged the patternTable: Bill doesn't follow rent here. Fix: Use another word.",
      ],
      findings: [
        { problem: "The tip's example is wrong. Fix: Translate it.", stepId: published[tip]?.id },
      ],
      status: "drafted",
    });
  });

  it("drafts again once a word fix changes what the writer reads", async () => {
    const lesson = await publishedLesson(uniqueDraft());
    mockActivities({ conversation: null, patternTable: null });
    mockCheck([]);
    await draftLessonActivities({ lessonId: lesson.id });

    await db
      .update(tables.lessonWords)
      .set({ translation: "o aluguel mensal" })
      .where(matching.lessonWords({ lessonId: lesson.id, position: 0 }));

    mockActivities({ conversation: null, patternTable: null });
    mockCheck([]);
    await draftLessonActivities({ lessonId: lesson.id });

    expect(generateLanguageLessonActivities).toHaveBeenCalledTimes(2);

    expect(generateLanguageLessonActivities).toHaveBeenLastCalledWith(
      expect.objectContaining({
        lesson: expect.objectContaining({
          words: expect.arrayContaining([
            expect.objectContaining({ translation: "o aluguel mensal" }),
          ]),
        }),
      }),
    );
  });

  it("checks a lesson with no new activities once and includes saved findings in the job result", async () => {
    const lesson = await publishedLesson(uniqueDraft());
    const [first] = await stepsOf(lesson.id);
    const base = await readLessonActivitiesSource(lesson.id);
    const reason = "Neither a conversation nor a table fits.";

    if (!base || !first) {
      throw new Error("Expected the published lesson to have a source");
    }

    mockActivities({ conversation: null, patternTable: null });
    mockCheck([{ fix: "Translate it.", problem: "The tip's example is wrong.", screen: 0 }]);

    const outcome = {
      findings: [{ problem: "The tip's example is wrong. Fix: Translate it.", stepId: first.id }],
      lessonId: lesson.id,
      reason,
      status: "skipped" as const,
    };

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toStrictEqual(outcome);
    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toStrictEqual(outcome);
    expect(generateLanguageLessonActivities).toHaveBeenCalledOnce();

    expect(checkLanguageLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ writerModel: PROVENANCE.model }),
    );

    await signInProposer();
    const started = await startLessonActivitiesJob({ lessonIds: [lesson.id] });

    if (started.status !== "started") {
      throw new Error(`Expected a new job, got ${started.status}`);
    }

    const jobId = started.job.id;

    try {
      await claimNextLessonActivity({ jobId, lane: 0 });

      await finishLessonActivity({
        jobId,
        state: { costUsd: 0, key: base, lessonId: lesson.id, outcome, stage: "done" },
      });
    } finally {
      await endLessonActivitiesJob(jobId);
    }

    await expect(readLessonActivitiesJob({ jobId })).resolves.toMatchObject({
      job: { counts: { skipped: 1 }, proposals: 0 },
      skipped: [{ findings: outcome.findings, lessonId: lesson.id, reason }],
      status: "ready",
    });
  });

  it("keeps published-screen findings when the check rejects the only new activity", async () => {
    const lesson = await publishedLesson(uniqueDraft());
    const published = await stepsOf(lesson.id);
    const afterTip = published.findIndex(({ kind }) => kind === "explanation") + 1;

    mockActivities({ conversation: null, patternTable: languagePatternTable() });

    mockCheck([
      { fix: "Translate it.", problem: "The tip's example is wrong.", screen: afterTip - 1 },
      { fix: "Use another word.", problem: "An example is wrong.", screen: afterTip },
    ]);

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toStrictEqual({
      findings: [
        {
          problem: "The tip's example is wrong. Fix: Translate it.",
          stepId: published[afterTip - 1]?.id,
        },
      ],
      lessonId: lesson.id,
      reason: "The check flagged the patternTable: An example is wrong. Fix: Use another word.",
      status: "skipped",
    });
  });

  it("drafts a flagged conversation again on the next run", async () => {
    const lesson = await publishedLesson(uniqueDraft());
    const published = await stepsOf(lesson.id);

    const firstTurn = published.findIndex(({ kind }) =>
      ["spokenAnswer", "typedAnswer", "summary"].includes(kind),
    );

    mockActivities({ conversation: languageConversation(), patternTable: null });
    mockCheck([{ fix: "Change the cue.", problem: "Ambiguous.", screen: firstTurn }]);

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toMatchObject({
      reason: expect.stringContaining("flagged the conversation"),
      status: "skipped",
    });

    mockActivities({ conversation: languageConversation(), patternTable: null });
    mockCheck([]);

    const second = await draftLessonActivities({ lessonId: lesson.id });

    expect(second).toMatchObject({
      added: [{ template: "conversation" }, { template: "conversation" }],
      status: "drafted",
    });

    expect(generateLanguageLessonActivities).toHaveBeenCalledTimes(2);

    await expectProposable(second);
  });

  it("rewrites the conversation of a lesson that has one in its place, keeping its pattern table", async () => {
    const draft = uniqueDraft();

    const lesson = await publishedLesson({
      ...draft,
      conversation: languageConversation(),
      patternTable: languagePatternTable(),
    });

    const published = await stepsOf(lesson.id);
    const old = published.findIndex((step) => step.kind === "reply");
    const table = published[screenWith(published, "patternTable")];
    const partner = "Corretor de imóveis";

    mockActivities({
      conversation: languageConversation({ partner }),
      patternTable: languagePatternTable(),
    });

    mockCheck([]);

    const result = await draftLessonActivities({ lessonId: lesson.id });

    if (result.status !== "drafted" || !("setScreens" in result)) {
      throw new Error(`Expected a draft, got ${JSON.stringify(result)}`);
    }

    expect(vi.mocked(generateLanguageLessonActivities)).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hasPatternTable: true,
        lesson: expect.objectContaining({
          sentences: draft.sentences.map(({ sentence, translation }) => ({
            sentence,
            translation,
          })),
        }),
      }),
    );

    expect(result.added).toStrictEqual([
      { screen: old + 1, template: "conversation" },
      { screen: old + 2, template: "conversation" },
    ]);

    expect(checkLanguageLesson).toHaveBeenCalledWith(
      expect.objectContaining({
        screens: expect.arrayContaining([
          expect.objectContaining({
            content: expect.objectContaining({
              answerTiles: ["How", "much", "is", "the", "rent?"],
              extraTiles: ["many", "are"],
            }),
            kind: "reply",
          }),
        ]),
      }),
    );

    expect(result.reason).toMatch(/^Replaces the conversation/u);

    expect(result.setScreens.screens[old]).toMatchObject({ content: { partner }, kind: "reply" });

    expect(result.setScreens.screens.filter((screen) => "id" in screen)).toStrictEqual(
      published.filter((step) => step.kind !== "reply").map(({ id }) => ({ id })),
    );

    expect(result.setScreens.screens).toContainEqual({ id: table?.id });

    await expectProposable(result);
  });

  it("replaces a dialogue written by the previous release after the migration", async () => {
    const lesson = await publishedLesson({
      ...uniqueDraft(),
      patternTable: languagePatternTable(),
    });

    const { id } = foundRow(
      await db.query.steps.findFirst({ where: { kind: "activity", lessonId: lesson.id } }),
    );

    await db
      .update(tables.steps)
      .set({ content: { template: "dialogueSimulator" } })
      .where(eq(tables.steps.id, id));

    mockActivities({ conversation: languageConversation(), patternTable: null });
    mockCheck([]);

    const result = await draftLessonActivities({ lessonId: lesson.id });

    expect(result).toMatchObject({
      added: [{ template: "conversation" }, { template: "conversation" }],
      status: "drafted",
    });

    expect("setScreens" in result && result.setScreens.screens).not.toContainEqual({ id });

    await expectProposable(result);
  });

  it("skips the draft when the writer has nothing to replace the published replies", async () => {
    const lesson = await publishedLesson({
      ...uniqueDraft(),
      conversation: languageConversation(),
    });

    mockActivities({ conversation: null, patternTable: null });
    mockCheck([]);

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "skipped",
    });
  });

  it.each(["flagged", "invalid"])(
    "keeps every published turn and sentence when the replacement is %s",
    async (replacement) => {
      const lesson = await publishedLesson({
        ...uniqueDraft(),
        conversation: languageConversation(),
        sentences: languageLessonDraft().sentences,
      });

      const published = await stepsOf(lesson.id);
      const old = published.findIndex((step) => step.kind === "reply");
      const flagged = replacement === "flagged";
      const conversation = languageConversation();

      if (replacement === "invalid") {
        conversation.turns.pop();
      }

      mockActivities({ conversation, patternTable: languagePatternTable() });

      mockCheck(
        flagged ? [{ fix: "Change the cue.", problem: "Ambiguous.", screen: old + 2 }] : [],
      );

      const result = await draftLessonActivities({ lessonId: lesson.id });

      const sentences = await db.query.lessonSentences.findMany({
        orderBy: { position: "asc" },
        where: { lessonId: lesson.id },
      });

      expect(result).toMatchObject({
        added: [{ template: "patternTable" }],
        dropped: [
          expect.stringContaining(
            flagged ? "flagged the conversation" : "conversation was left out",
          ),
        ],
        setScreens: {
          screens: expect.arrayContaining(published.map(({ id }) => ({ id }))),
          sentences: sentences.map(({ sentenceId }) => ({ id: sentenceId })),
        },
        status: "drafted",
      });

      await expectProposable(result);
    },
  );
});
