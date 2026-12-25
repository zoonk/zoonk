import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { dataTableFixture, lessonDataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  answerExplanationFixture,
  libraryStepFixture,
} from "@zoonk/testing/fixtures/library-steps";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { mockSession } from "../_test-utils/mock-session";
import { mockClipVoice } from "../audio/_test-utils/clip-voice";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { drawActivityData } from "../library/activities/activity-data";
import { loadLessonDataTables } from "../library/data-tables/load-data-tables";
import { drawnIcon } from "../library/icons/_test-utils/icon-images";
import { CURRENT_STEPS, deleteRetiredSteps } from "../library/lessons/lesson-versions";
import { regionLiteracyChart } from "../library/quality/_test-utils/data-tables";
import { writtenTemperatureLesson } from "../library/quality/_test-utils/written-lessons";
import { drawWrittenVisual } from "../library/quality/_utils/drawn-visuals";
import {
  approve,
  intro,
  optionsFor,
  proposeFix,
  publishedLesson,
  question,
  revertInAdmin,
  signInApprover,
  signInProposer,
  skilledLanguageLesson,
} from "./_test-utils/content-fix-steps";
import { recordFixClip } from "./_test-utils/mock-fix-voice";
import * as vocabulary from "./handlers/lesson-screens/vocabulary";
import {
  listPendingFixMedia,
  produceFixIdeaIcon,
  recordFixMedia,
} from "./prepare-content-fix-media";
import { proposeContentFix } from "./propose-content-fix";

const reason = "Correct the lesson";

function change(id: string, screens: object[], fields: object = {}) {
  return { id, model: "Lesson", setScreens: { screens, version: 1, ...fields } };
}

function current(lessonId: string) {
  return db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId, ...CURRENT_STEPS },
    with: { answerExplanations: true, item: true, sharedTutorAnswers: true },
  });
}

async function apply(changes: object[]) {
  await signInProposer();
  const fix = await proposeFix({ changes, reason });
  const { key } = await signInApprover();

  await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
    fix: { status: "applied" },
  });

  return { fix, key };
}

describe("publishing one reviewed lesson screen version", () => {
  it("records the confirmed table read by each new chart, explore and check", async () => {
    const { fields, template } = activityContentFixtures.chartReader;

    const observations = fields.points.map(({ x, y }) => ({
      column: null,
      id: String(x),
      printed: String(y),
      row: String(x),
      status: "value",
      value: y,
    }));

    const [{ lesson, reading }, skill, chartTable, exploreTable] = await Promise.all([
      publishedLesson(),
      skillFixture(),
      dataTableFixture(),
      dataTableFixture({ observations, unit: "ppm" }),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
      lessonDataTableFixture({ dataTableId: chartTable.id, lessonId: lesson.id }),
      lessonDataTableFixture({ dataTableId: exploreTable.id, lessonId: lesson.id }),
    ]);

    const dataTables = await loadLessonDataTables(lesson.id);

    const { visual } = drawWrittenVisual({
      tables: dataTables,
      visual: regionLiteracyChart({ table: chartTable.id }),
    });

    const { content: explore } = drawActivityData({
      content: {
        data: { observations: observations.map(({ id }) => id), table: exploreTable.id },
        fields,
        template,
      },
      tables: dataTables,
    });

    await apply([
      change(lesson.id, [
        { id: reading.id },
        { content: { text: "Regional literacy rates vary.", visual }, kind: "explanation" },
        { content: { explore, text: "Explore how the rate changes." }, kind: "explanation" },
        { content: { ...question, visual }, kind: "check" },
      ]),
    ]);

    const chartSource = [{ contentHash: chartTable.sourceHash, sourceId: chartTable.sourceId }];

    const exploreSource = [
      { contentHash: exploreTable.sourceHash, sourceId: exploreTable.sourceId },
    ];

    await expect(
      db.query.steps.findMany({
        columns: {},
        orderBy: { position: "asc" },
        where: { ...CURRENT_STEPS, lessonId: lesson.id },
        with: { sources: { columns: { contentHash: true, sourceId: true } } },
      }),
    ).resolves.toStrictEqual(
      [[], chartSource, exploreSource, chartSource].map((sources) => ({ sources })),
    );
  });

  it("checks a lesson whose kept word gets its recording while the check reads it", async () => {
    const { lesson, steps, word } = await skilledLanguageLesson();
    const read = vocabulary.resolveVocabulary;

    vi.spyOn(vocabulary, "resolveVocabulary").mockImplementation(async (...args) => {
      await asAnotherRequest(() =>
        db
          .update(tables.words)
          .set({ audioUrl: "https://blob.test/rent.mp3" })
          .where(eq(tables.words.id, word.id))
          .returning()
          .then(foundRow),
      );

      return read(...args);
    });

    await signInProposer();

    await expect(
      proposeContentFix(
        {
          changes: [
            change(
              lesson.id,
              steps.map(({ id }) => ({ id })),
            ),
          ],
          reason,
        },
        { check: true },
      ),
    ).resolves.toStrictEqual({ fixes: expect.any(Array), status: "checked" });
  });

  it("reorders, edits, removes and adds screens, remaps quotes and restores the reviewed snapshot after the retired sweep", async () => {
    const { lesson, reading, check } = await publishedLesson();

    const [edited, removed] = await Promise.all(
      [2, 3].map((position) =>
        libraryStepFixture({ content: intro, lessonId: lesson.id, position }),
      ),
    );

    if (!edited || !removed) {
      throw new Error("missing steps");
    }

    await Promise.all([
      answerExplanationFixture({ stepId: reading.id }),
      answerExplanationFixture({ stepId: edited.id }),
    ]);

    const { fix, key } = await apply([
      change(lesson.id, [
        { content: { ...intro, title: "Numbers" }, id: edited.id },
        { id: reading.id },
        { id: check.id },
        { content: { ...intro, title: "Another example" }, kind: "explanation" },
      ]),
    ]);

    const next = await current(lesson.id);

    expect(next).toHaveLength(4);

    expect(
      next.every(
        (screen) =>
          screen.version === 2 &&
          ![reading.id, check.id, edited.id, removed.id].includes(screen.id),
      ),
    ).toBe(true);

    expect(next[0]).toMatchObject({
      answerExplanations: [],
      content: { title: "Numbers" },
      model: "staff",
      promptVersion: "setScreens",
      runId: fix.id,
    });

    expect(next[1]).toMatchObject({
      generatedAt: reading.generatedAt,
      model: reading.model,
      promptVersion: reading.promptVersion,
      runId: reading.runId,
    });

    expect(next[3]).toMatchObject({ model: "staff", runId: fix.id });
    expect(next[1]?.answerExplanations).toHaveLength(1);

    expect(next[2]?.content).toMatchObject({ basis: { position: 1, quote: question.basis.quote } });

    await db
      .update(tables.steps)
      .set({ retiredAt: new Date(0) })
      .where(matching.steps({ lessonId: lesson.id, version: 1 }));

    await deleteRetiredSteps();
    const inverse = await revertInAdmin({ fixId: fix.id, reason: "Restore the previous lesson" });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const calls = await db.$count(
      tables.aiCalls,
      matching.aiCalls({ runId: { in: [fix.id, inverse.fix.id] } }),
    );

    expect(calls).toBe(0);
    expect(voiceClipWithModel).not.toHaveBeenCalled();
    expect(generateLessonImage).not.toHaveBeenCalled();
    expect(generateLessonIconImage).not.toHaveBeenCalled();

    const restored = await current(lesson.id);

    expect(restored.map((screen) => screen.content)).toStrictEqual([intro, question, intro, intro]);

    expect(restored[2]).toMatchObject({
      answerExplanations: [],
      generatedAt: edited.generatedAt,
      model: edited.model,
      promptVersion: edited.promptVersion,
      runId: edited.runId,
    });

    expect(restored.every((screen) => screen.version === 3)).toBe(true);
  });

  it("approves after learners cache answers on a kept screen", async () => {
    const { lesson, reading, check } = await publishedLesson();
    await signInProposer();

    const fix = await proposeFix({
      changes: [change(lesson.id, [{ id: reading.id }, { id: check.id }])],
      reason,
    });

    const explanation = await answerExplanationFixture({ stepId: check.id });

    const tutor = foundRow(
      await db
        .insert(tables.tutorSharedAnswers)
        .values({
          answer: "Think of a number line.",
          model: "test",
          promptVersion: "1",
          question: "Can you make it simpler?",
          runId: "test",
          stepId: check.id,
          suggestion: "simpler",
        })
        .returning(),
    );

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const screens = await current(lesson.id);
    const next = screens.find(({ kind }) => kind === "check");

    expect(next).toMatchObject({
      answerExplanations: [{ explanation: explanation.explanation }],
      sharedTutorAnswers: [{ answer: tutor.answer }],
      version: 2,
    });
  });

  it("reverts after a learner caches an explanation on the published fix", async () => {
    const { lesson, reading, check } = await publishedLesson();
    const { fix, key } = await apply([change(lesson.id, [{ id: reading.id }, { id: check.id }])]);

    const next = foundRow(
      await db.query.steps.findFirst({
        where: { kind: "check", lessonId: lesson.id, ...CURRENT_STEPS },
      }),
    );

    await answerExplanationFixture({ stepId: next.id });

    const inverse = await revertInAdmin({ fixId: fix.id, reason: "Restore the previous screens" });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const screens = await current(lesson.id);
    const restored = screens.find(({ kind }) => kind === "check");

    expect(restored).toMatchObject({ answerExplanations: [], version: 3 });
  });

  it("keeps a question's quote when the screen it quotes is replaced by one saying the same sentence", async () => {
    const { lesson, check } = await publishedLesson();

    await apply([
      change(lesson.id, [
        { content: { ...intro, title: "Adding again" }, kind: "explanation" },
        { id: check.id },
      ]),
    ]);

    const next = await current(lesson.id);

    expect(next[1]?.content).toMatchObject({ basis: question.basis });
  });

  it("refuses a replaced screen that holds the question's quote only inside another sentence", async () => {
    const { lesson, check } = await publishedLesson();
    await signInProposer();

    const result = await proposeContentFix({
      changes: [
        change(lesson.id, [
          { content: { ...intro, text: "Forty-Two and two make four." }, kind: "explanation" },
          { id: check.id },
        ]),
      ],
      reason,
    });

    expect(result).toMatchObject({
      message: expect.stringContaining("screens[1].content.basis.position"),
      status: "invalid",
    });
  });

  it("refuses both a lost quote and an unknown skill and rejects overlapping batch writes", async () => {
    const { lesson, check, reading } = await publishedLesson();
    await signInProposer();

    const invalid = await proposeContentFix({
      changes: [
        change(lesson.id, [
          { id: check.id },
          { content: intro, kind: "explanation", skillId: crypto.randomUUID() },
        ]),
      ],
      reason,
    });

    expect(invalid).toMatchObject({
      message: expect.stringContaining("screens[0].content.basis.position"),
      status: "invalid",
    });

    expect(invalid).toMatchObject({ message: expect.stringContaining("screens[1].skillId") });

    const overlap = await proposeContentFix({
      fixes: [
        { changes: [change(lesson.id, [{ id: reading.id }])] },
        {
          changes: [
            {
              id: check.id,
              model: "Step",
              set: { content: { ...question, question: "What is the sum?" } },
            },
          ],
        },
      ],
      reason,
    });

    expect(overlap).toMatchObject({
      message: expect.stringContaining("also changes"),
      status: "invalid",
    });
  });

  it("detects an in-place edit after review and publishes nothing", async () => {
    const { lesson, reading } = await publishedLesson();
    await signInProposer();
    const fix = await proposeFix({ changes: [change(lesson.id, [{ id: reading.id }])], reason });

    await db
      .update(tables.steps)
      .set({ content: { ...intro, title: "Changed while waiting" } })
      .where(eq(tables.steps.id, reading.id));

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "stale" },
    });

    await expect(current(lesson.id)).resolves.toHaveLength(2);
  });

  it.each(["LessonWord", "LessonSentence"] as const)(
    "keeps a newer screen-list translation when reverting a %s fix",
    async (model) => {
      const { lesson, sentence, steps, word } = await languageLessonFixture();
      const wordChange = model === "LessonWord";

      const { fix } = await apply([
        {
          id: wordChange
            ? { lessonId: lesson.id, wordId: word.id }
            : { lessonId: lesson.id, sentenceId: sentence.id },
          model,
          set: { translation: "Primeira correção" },
        },
      ]);

      const translation = "Correção mais recente";

      const { key } = await apply([
        change(
          lesson.id,
          steps.map(({ id }) => ({ id })),
          wordChange
            ? { words: [{ id: word.id, translation }] }
            : { sentences: [{ id: sentence.id, otherTranslationOrders: [], translation }] },
        ),
      ]);

      const inverse = await revertInAdmin({ fixId: fix.id, reason: "Undo the first correction" });

      if (inverse.status !== "proposed") {
        throw new Error(JSON.stringify(inverse));
      }

      await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
        fix: { status: "stale" },
      });

      const row = wordChange
        ? foundRow(await db.query.lessonWords.findFirst({ where: { lessonId: lesson.id } }))
        : foundRow(await db.query.lessonSentences.findFirst({ where: { lessonId: lesson.id } }));

      expect(row.translation).toBe(translation);
    },
  );

  it("refuses to restore a screen list after a newer lesson word correction", async () => {
    const { lesson, steps, word } = await languageLessonFixture();

    const { fix } = await apply([
      change(
        lesson.id,
        steps.map(({ id }) => ({ id })),
        { words: [{ id: word.id, translation: "Primeira correção" }] },
      ),
    ]);

    const translation = "Correção mais recente";

    await apply([
      { id: { lessonId: lesson.id, wordId: word.id }, model: "LessonWord", set: { translation } },
    ]);

    await expect(
      revertInAdmin({ fixId: fix.id, reason: "Restore the original screen list" }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("the lesson changed after approval"),
      status: "invalid",
    });

    await expect(
      db.query.lessonWords.findFirst({ where: { lessonId: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ translation });
  });

  it("publishes two Vietnamese tones with their recordings, translations and existing map ideas", async () => {
    const { lesson, steps, word, sentence } = await skilledLanguageLesson({
      language: "en",
      wordText: "ma",
      wordTranslation: "ghost",
    });

    const ideas = [
      { text: "Ma means ghost." },
      { text: "Má means mom." },
      { text: "Mà means but." },
    ];

    await Promise.all([
      db
        .update(tables.lessons)
        .set({ summary: { ideas }, targetLanguage: "vi" })
        .where(eq(tables.lessons.id, lesson.id)),
      db.update(tables.words).set({ targetLanguage: "vi" }).where(eq(tables.words.id, word.id)),
      db
        .update(tables.sentences)
        .set({ targetLanguage: "vi" })
        .where(eq(tables.sentences.id, sentence.id)),
    ]);

    const additions = [
      { distractors: ["ma", "mà"], key: "rising", translation: "mom", word: "má" },
      {
        distractors: ["ma", "má"],
        key: "falling",
        pronunciation: "mah",
        readingIpa: "/ma˨˩/",
        translation: "but",
        word: "mà",
      },
    ];

    const original = foundRow(
      await db
        .insert(tables.words)
        .values({
          audioUrl: "https://blob.test/original.mp3",
          organizationId: word.organizationId,
          targetLanguage: "vi",
          word: "mà",
        })
        .returning(),
    );

    const existing = foundRow(
      await db
        .insert(tables.words)
        .values({ organizationId: word.organizationId, targetLanguage: "vi", word: "má" })
        .returning(),
    );

    const input = {
      changes: [
        change(
          lesson.id,
          [
            ...steps.map(({ id }) => ({ id })),
            ...additions.flatMap((row, i) =>
              ["vocabulary", "translation"].map((kind) => ({ idea: i + 1, kind, word: row.key })),
            ),
          ],
          { words: [{ id: word.id }, ...additions] },
        ),
      ],
      reason,
    };

    await signInProposer();

    await expect(proposeContentFix(input, { check: true })).resolves.toMatchObject({
      fixes: [
        {
          media: [
            { kind: "clip", text: "má" },
            { kind: "clip", reading: { ipa: "ma˨˩", translation: "but" }, text: "mà" },
          ],
        },
      ],
      status: "checked",
    });

    const fix = await proposeFix(input);
    const { key } = await signInApprover();

    await expect(optionsFor(fix.id)).resolves.toMatchObject({ status: "changed" });
    expect(voiceClipWithModel).not.toHaveBeenCalled();

    mockClipVoice();
    const needs = await listPendingFixMedia(fix.id);
    const clips = needs.filter((need) => need.kind === "clip");
    const [first, second] = clips;

    if (!first || !second) {
      throw new Error("Expected both tone clips");
    }

    await recordFixClip({ fixId: fix.id, need: first });

    await expect(optionsFor(fix.id)).resolves.toMatchObject({ status: "changed" });

    await recordFixClip({ fixId: fix.id, need: second });

    expect(voiceClipWithModel).toHaveBeenCalledTimes(2);

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const words = await db.query.lessonWords.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id },
      with: { word: true },
    });

    expect(words.map((row) => [row.word.word, row.translation])).toStrictEqual([
      ["ma", "ghost"],
      ["má", "mom"],
      ["mà", "but"],
    ]);

    const screens = await current(lesson.id);
    const added = screens.slice(steps.length);

    expect(added.map(({ kind, wordId }) => [kind, wordId])).toStrictEqual(
      additions.flatMap((_, index) =>
        ["vocabulary", "translation"].map((kind) => [kind, words[index + 1]?.wordId]),
      ),
    );

    expect(added.map(({ marks }) => marks)).toMatchObject([
      { ideaIndex: 1 },
      { ideaIndex: 1 },
      { ideaIndex: 2 },
      { ideaIndex: 2 },
    ]);

    expect(words[1]?.word).toMatchObject({
      audioUrl: expect.stringContaining("blob.test"),
      id: existing.id,
    });

    expect(words[2]?.word).toMatchObject({
      audioUrl: expect.stringContaining("blob.test"),
      romanization: null,
    });

    expect(words[2]?.word.audioUrl).not.toBe(words[1]?.word.audioUrl);
    expect(words[2]).toMatchObject({ pronunciation: "mah", word: { readingKey: "ipa:ma˨˩" } });
    expect(words[2]?.word.audioUrl).not.toBe(original.audioUrl);

    await expect(
      db.query.words.findFirst({ where: { id: original.id } }).then(foundRow),
    ).resolves.toStrictEqual(original);

    const inverse = await revertInAdmin({
      fixId: fix.id,
      reason: "Restore the previous vocabulary",
    });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.$count(tables.lessonWords, eq(tables.lessonWords.lessonId, lesson.id)),
    ).resolves.toBe(1);

    await expect(
      db.$count(
        tables.words,
        matching.words({
          audioUrl: { isNotNull: true },
          id: { in: words.slice(1).map(({ wordId }) => wordId) },
        }),
      ),
    ).resolves.toBe(2);

    expect(vi.mocked(voiceClipWithModel).mock.calls.map(([request]) => request.text)).toStrictEqual(
      ["má", "mà"],
    );
  });

  it("moves marks by idea identity and regenerates the closing summary from the final ideas", async () => {
    const { lesson, reading } = await publishedLesson();
    const ideas = [{ text: "One apple." }, { text: "Two apples." }, { text: "Three apples." }];

    await Promise.all([
      db.update(tables.lessons).set({ summary: { ideas } }).where(eq(tables.lessons.id, lesson.id)),
      db
        .update(tables.steps)
        .set({
          marks: { example: null, iconId: null, iconPending: false, ideaIndex: 2, underline: null },
        })
        .where(eq(tables.steps.id, reading.id)),
    ]);

    await signInProposer();

    const fix = await proposeFix({
      changes: [
        change(lesson.id, [{ id: reading.id }, { content: { ideas }, kind: "summary" }], {
          ideas: [{ from: 2 }, { label: "Four", text: "Four apples." }],
        }),
      ],
      reason,
    });

    const [media] = await listPendingFixMedia(fix.id);

    if (media?.kind !== "ideaIcon") {
      throw new Error("Expected a pending idea icon");
    }

    storeBlobUploads();

    vi.mocked(generateLessonIconImage).mockResolvedValueOnce({
      data: { image: { mediaType: "image/png", uint8Array: new Uint8Array(await drawnIcon()) } },
      prompt: "test",
      provenance: {
        generatedAt: "2026-11-05T12:00:00.000Z",
        model: "openai/gpt-image-2.5-flare",
        promptVersion: "icon-style-test",
        runId: "idea-icon-test",
      },
    } as never);

    const result = await produceFixIdeaIcon({ fixId: fix.id, media });

    expect(result).toMatchObject({ kind: "ideaIcon" });

    await recordFixMedia({ fixId: fix.id, key: media.key, result });
    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({
      summary: {
        ideas: [
          { text: "Three apples." },
          { iconId: expect.any(String), label: "Four", text: "Four apples." },
        ],
      },
    });

    expect(generateLessonIconImage).toHaveBeenCalledOnce();

    const next = await current(lesson.id);

    expect(next[0]?.marks).toMatchObject({ ideaIndex: 0 });
    expect(next[1]?.content).toStrictEqual({ ideas: [ideas[2], { text: "Four apples." }] });
  });

  it("gives an added screen the skill it names, or else the lesson's first skill", async () => {
    const { lesson, steps, word } = await languageLessonFixture();
    const [first, second] = await Promise.all([skillFixture(), skillFixture()]);

    await db
      .insert(tables.words)
      .values({
        audioUrl: "https://audio.test/deposit.mp3",
        organizationId: word.organizationId,
        targetLanguage: word.targetLanguage,
        word: "deposit",
      });

    await db
      .insert(tables.lessonSkills)
      .values({ createdAt: new Date("2026-01-02"), lessonId: lesson.id, skillId: second.id });

    await db
      .insert(tables.lessonSkills)
      .values({ createdAt: new Date("2026-01-01"), lessonId: lesson.id, skillId: first.id });

    await apply([
      change(
        lesson.id,
        [
          ...steps.map(({ id }) => ({ id })),
          { kind: "vocabulary", word: "deposit" },
          { kind: "translation", skillId: second.id, word: "deposit" },
          { content: intro, kind: "explanation" },
        ],
        {
          words: [
            { id: word.id },
            {
              distractors: ["debit", "despot"],
              key: "deposit",
              translation: "depósito",
              word: "deposit",
            },
          ],
        },
      ),
    ]);

    const screens = await current(lesson.id);
    const added = screens.slice(steps.length);

    expect(added.map(({ kind, skillId }) => ({ kind, skillId }))).toStrictEqual([
      { kind: "vocabulary", skillId: first.id },
      { kind: "translation", skillId: second.id },
      { kind: "explanation", skillId: first.id },
    ]);
  });

  it("marks an added reply as owing the clips of its lines, and a kept screen as owing none", async () => {
    const [{ lesson, sentence, steps }, skill] = await Promise.all([
      languageLessonFixture(),
      skillFixture(),
    ]);

    await db.insert(tables.lessonSkills).values({ lessonId: lesson.id, skillId: skill.id });

    const content = {
      cue: "Pergunte o valor.",
      partner: "Proprietário",
      thread: [{ speaker: "them", text: "Any questions?" }],
    };

    await apply([
      change(lesson.id, [
        ...steps.map(({ id }) => ({ id })),
        { content, kind: "reply", sentence: sentence.id },
      ]),
    ]);

    const screens = await current(lesson.id);

    expect(
      screens.map(({ clipsOwedAt, kind }) => ({ kind, owed: clipsOwedAt !== null })),
    ).toStrictEqual([
      ...steps.map(({ kind }) => ({ kind, owed: false })),
      { kind: "reply", owed: true },
    ]);
  });

  it("refuses an added question without a skill and flags distractors that are the lesson's translations", async () => {
    const { lesson, steps, word } = await languageLessonFixture();
    await signInProposer();

    const input = {
      changes: [
        change(
          lesson.id,
          [...steps.map(({ id }) => ({ id })), { kind: "translation", word: "deposit" }],
          {
            words: [
              { distractors: ["deposit", "aluguel"], id: word.id },
              {
                distractors: ["debit", "Depósito", "conta"],
                key: "deposit",
                translation: "depósito",
                word: "deposit",
              },
            ],
          },
        ),
      ],
      reason,
    };

    await expect(proposeContentFix(input, { check: true })).resolves.toMatchObject({
      message: expect.stringContaining(`screens[${String(steps.length)}].skillId`),
      status: "invalid",
    });

    const skill = await skillFixture();
    await db.insert(tables.lessonSkills).values({ lessonId: lesson.id, skillId: skill.id });

    await expect(proposeContentFix(input, { check: true })).resolves.toMatchObject({
      fixes: [
        {
          effects: expect.arrayContaining([
            { kind: "distractorsLikeTranslations", texts: ["aluguel"], wordId: word.id },
            {
              kind: "distractorsLikeTranslations",
              texts: ["Depósito"],
              wordId: expect.any(String),
            },
          ]),
        },
      ],
      status: "checked",
    });
  });

  it("draws a numeric check in the lesson's skill and creates its practice item from the same calculation", async () => {
    const { lesson, reading } = await publishedLesson();
    const skill = await skillFixture();
    await db.insert(tables.lessonSkills).values({ lessonId: lesson.id, skillId: skill.id });

    const numeric = writtenTemperatureLesson().screens.find(
      (screen) => screen.kind === "mathCheck",
    );

    if (numeric?.kind !== "mathCheck") {
      throw new Error("missing numeric fixture");
    }

    const { fix, key } = await apply([
      change(lesson.id, [
        { id: reading.id },
        {
          kind: "check",
          numeric: {
            context: numeric.context,
            correctReason: numeric.correctReason,
            math: numeric.math,
            question: numeric.question,
          },
        },
      ]),
    ]);

    const screens = await current(lesson.id);

    expect(screens[1]).toMatchObject({
      content: { options: expect.any(Array) },
      item: { format: "numeric", model: "staff", skillId: skill.id },
      kind: "check",
    });

    const inverse = await revertInAdmin({ fixId: fix.id, reason: "Restore the original practice" });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });
  });

  it("finishes the old version when its only graded screen was excused before any answer was saved", async () => {
    const { lesson, word, steps } = await skilledLanguageLesson();
    const translation = steps.find((screen) => screen.kind === "translation");

    if (!translation) {
      throw new Error("missing translation");
    }

    await db
      .delete(tables.steps)
      .where(matching.steps({ kind: { ne: "translation" }, lessonId: lesson.id }));

    await db.delete(tables.lessonSentences).where(eq(tables.lessonSentences.lessonId, lesson.id));

    const user = await userFixture();
    mockSession(user.id);
    const start = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id });

    if (start.status !== "started") {
      throw new Error("run did not start");
    }

    const input = { durationMs: 3000, runId: start.run.runId, timeZone: "UTC" };

    await apply([
      change(lesson.id, [{ content: { ...question, basis: null }, kind: "check" }], { words: [] }),
    ]);

    mockSession(user.id);

    await expect(
      checkLessonStep({
        input: { ...input, answer: { kind: "translation", selectedOptionId: word.id } },
        stepId: translation.id,
      }),
    ).resolves.toMatchObject({ result: { checked: false }, status: "checked" });

    await expect(completeLibraryLesson({ input, lessonId: lesson.id })).resolves.toMatchObject({
      completion: { correctCount: 0, incorrectCount: 0 },
      status: "completed",
    });
  });

  it("finishes an open run after a fix removes its word, without saving an incorrect answer", async () => {
    const { lesson, steps, word } = await languageLessonFixture();
    const translation = steps.find((screen) => screen.kind === "translation");

    const check = await libraryStepFixture({
      content: { ...question, basis: null },
      kind: "check",
      lessonId: lesson.id,
      position: 5,
    });

    if (!translation) {
      throw new Error("missing translation");
    }

    const user = await userFixture();
    mockSession(user.id);
    const start = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id });

    if (start.status !== "started") {
      throw new Error("run did not start");
    }

    const input = { durationMs: 3000, runId: start.run.runId, timeZone: "UTC" };

    await checkLessonStep({
      input: { ...input, answer: { kind: "check", optionId: "a" } },
      stepId: check.id,
    });

    await apply([change(lesson.id, [{ id: check.id }], { sentences: [], words: [] })]);
    mockSession(user.id);

    await expect(
      checkLessonStep({
        input: { ...input, answer: { kind: "translation", selectedOptionId: word.id } },
        stepId: translation.id,
      }),
    ).resolves.toMatchObject({ result: { checked: false }, status: "checked" });

    await expect(completeLibraryLesson({ input, lessonId: lesson.id })).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 0 },
      status: "completed",
    });
  });
});
