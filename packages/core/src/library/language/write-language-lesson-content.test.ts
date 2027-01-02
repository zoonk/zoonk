import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { generateLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  sentenceFixture,
  wordFixture,
  wordPronunciationFixture,
} from "@zoonk/testing/fixtures/words";
import { taskResult } from "@zoonk/testing/task-result";
import { toSerbianLatin } from "@zoonk/utils/reading-script";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { SPEECH_PROVENANCE, mockClipVoice, voicedClip } from "../../audio/_test-utils/clip-voice";
import { findPronunciationReviewWords } from "../../language/pronunciation/schedule-pronunciation-reviews";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { STEP_CONTRACT_VERSION, parseStepContent } from "../steps/contract/step-contract";
import { type languageLessonDraft, uniqueDraft } from "./_test-utils/language-lesson-draft";
import { publishLanguageDraft } from "./_test-utils/publish-language-draft";
import { randomSerbianKey } from "./_test-utils/random-serbian-key";
import { loadPracticeWords } from "./_utils/practice-words";
import { findSilentAudio, recordUnvoiceableAudio } from "./silent-audio";
import { writeLanguageLessonDraft } from "./write-language-lesson-content";

type Draft = ReturnType<typeof languageLessonDraft>;

async function writeAndPublishLanguageLesson(
  input: Parameters<typeof writeLanguageLessonDraft>[0],
) {
  const written = await writeLanguageLessonDraft(input);

  if (written.status !== "drafted") {
    return written;
  }

  const published = await publishLanguageDraft({ ...input, draft: written.draft });
  return { status: published ? "published" : "notClaimed" };
}

function linksOf(lessonId: string) {
  return db.query.lessonWords.findMany({ orderBy: { position: "asc" }, where: { lessonId } });
}

function mockDraft(draft: Draft, runId: string = crypto.randomUUID()) {
  vi.mocked(generateLanguageLesson).mockResolvedValueOnce(
    taskResult(draft, { model: "openai/gpt-6-sol", promptVersion: "test-prompt", runId }),
  );
}

async function claimLanguageLesson(attrs: {
  language: string;
  chapterId?: string;
  level?: "beginner" | "intermediate";
  targetLanguage?: string;
}) {
  const lesson = await libraryLessonFixture({
    canDo: "Ask how much the rent is",
    description: "Ask about the rent and the deposit",
    language: attrs.language,
    level: attrs.level ?? "intermediate",
    targetLanguage: attrs.targetLanguage ?? "en",
    title: "Asking about the rent",
    ...(attrs.chapterId ? { homeChapterId: attrs.chapterId } : {}),
  });

  const workflowRunId = crypto.randomUUID();
  await claimLibraryGeneration({ id: lesson.id, target: "lessonContent", workflowRunId });

  return { lesson, workflowRunId };
}

async function writeInChapter(chapterId: string, position: number, draft: Draft) {
  const claimed = await claimLanguageLesson({ chapterId, language: "pt", level: "beginner" });
  await chapterLessonFixture({ chapterId, lessonId: claimed.lesson.id, position });
  mockDraft(draft);
  mockClipVoice();

  await writeAndPublishLanguageLesson({
    lessonId: claimed.lesson.id,
    workflowRunId: claimed.workflowRunId,
  });

  return vi.mocked(generateLanguageLesson).mock.calls.at(-1)?.[0];
}

type PlayedExercise = Extract<PlayableLibraryStep, { exercise: unknown }>;

async function playedExercise(lessonId: string, matches: (step: PlayedExercise) => boolean) {
  const played = await getPlayableLibraryLesson({ lessonId });
  const steps = played?.status === "ready" ? played.lesson.steps : [];
  return foundRow(steps.filter((step) => "exercise" in step).find((step) => matches(step)));
}

describe(writeLanguageLessonDraft, () => {
  it("records a shared draft's first passing code check before publication", async () => {
    await aiOrganizationFixture();
    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    const writerRunId = crypto.randomUUID();
    const draft = uniqueDraft(crypto.randomUUID());

    mockDraft(draft, writerRunId);

    await expect(
      writeLanguageLessonDraft({ lessonId: lesson.id, workflowRunId }),
    ).resolves.toMatchObject({ status: "drafted" });

    const decisions = () =>
      db.query.lessonQualityDecisions.findMany({ where: { lessonId: lesson.id } });

    await expect(decisions()).resolves.toMatchObject([
      { blocking: [], outcome: "passed", phase: "codeCheck", writerRunId },
    ]);

    mockDraft({ ...draft, sentences: [] }, writerRunId);

    await expect(
      writeLanguageLessonDraft({ lessonId: lesson.id, workflowRunId }),
    ).resolves.toStrictEqual({ status: "heldBack" });

    await expect(decisions()).resolves.toMatchObject([
      { blocking: [], outcome: "passed", phase: "codeCheck", writerRunId },
    ]);
  });

  it("records the unusable word when raw HTML holds back an otherwise complete lesson", async () => {
    await aiOrganizationFixture();
    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    const draft = uniqueDraft(crypto.randomUUID());
    draft.words[0]!.word = "<b>deposit</b>";
    mockDraft(draft, crypto.randomUUID());

    await expect(
      writeLanguageLessonDraft({ lessonId: lesson.id, workflowRunId }),
    ).resolves.toStrictEqual({ status: "heldBack" });

    await expect(
      db.query.lessonQualityDecisions.findFirst({ where: { lessonId: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({
      blocking: [{ code: "unrenderedText", problem: expect.stringContaining("<b>deposit</b>") }],
    });
  });

  it("writes nothing for a run that doesn't hold the claim", async () => {
    const lesson = await libraryLessonFixture({ language: "pt", targetLanguage: "en" });

    await expect(
      writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId: crypto.randomUUID() }),
    ).resolves.toStrictEqual({ status: "notClaimed" });

    expect(generateLanguageLesson).not.toHaveBeenCalled();
  });

  it("publishes the lesson with its pair's words, sentences, screens and summary", async () => {
    await aiOrganizationFixture();
    const key = crypto.randomUUID();

    const [chapter, skill] = await Promise.all([
      libraryChapterFixture({
        language: "pt",
        objectives: ["Alugar um apartamento"],
        targetLanguage: "en",
        title: "Alugando um apartamento",
      }),
      skillFixture(),
    ]);

    const { lesson, workflowRunId } = await claimLanguageLesson({
      chapterId: chapter.id,
      language: "pt",
    });

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    const writerRunId = crypto.randomUUID();
    const draft = uniqueDraft(key);
    draft.words[0]!.use = "Perguntar quanto custa morar ali";
    mockDraft(draft, writerRunId);
    mockClipVoice();

    const result = await writeAndPublishLanguageLesson({
      lessonId: lesson.id,
      speed: "fast",
      workflowRunId,
    });

    expect(result).toStrictEqual({ status: "published" });

    expect(vi.mocked(generateLanguageLesson).mock.calls[0]?.[0]).toMatchObject({
      learnerLanguage: "pt",
      lessonCanDo: "Ask how much the rent is",
      level: "B1–B2",
      speed: "fast",
      targetLanguage: "en",
      unitCanDos: ["Alugar um apartamento"],
      unitTitle: "Alugando um apartamento",
    });

    const saved = foundRow(
      await db.query.lessons.findFirst({
        where: { id: lesson.id },
        with: {
          sentences: { orderBy: { position: "asc" }, with: { sentence: true } },
          steps: { orderBy: { position: "asc" } },
          words: {
            orderBy: { position: "asc" },
            with: { word: { with: { pronunciations: true } } },
          },
        },
      }),
    );

    expect(saved).toMatchObject({ contentStatus: "completed" });
    expect(saved.sentences).toHaveLength(3);
    expect(saved.sentences.every((row) => row.ordersOwedAt !== null)).toBe(true);

    expect(saved.summary).toStrictEqual({
      ideas: [
        { label: `the rent ${key}`, text: "Perguntar quanto custa morar ali" },
        { label: `the deposit ${key}`, text: "a caução" },
        { label: `the utilities ${key}`, text: "as contas da casa" },
      ],
    });

    expect(saved.words[0]).toMatchObject({
      distractors: [`the deposit ${key}`, `the utilities ${key}`],
      model: "openai/gpt-6-sol",
      note: "Em português, 'renda' é o que você ganha; 'rent' é o aluguel.",
      translation: "o aluguel",
    });

    expect(saved.words[0]?.word).toMatchObject({
      audioModel: SPEECH_PROVENANCE.model,
      audioPromptVersion: SPEECH_PROVENANCE.promptVersion,
      audioRunId: SPEECH_PROVENANCE.runId,
      audioUrl: expect.stringContaining("blob.test"),
      model: "openai/gpt-6-sol",
      promptVersion: "test-prompt",
      runId: writerRunId,
      targetLanguage: "en",
    });

    expect(saved.sentences[0]?.sentence).toMatchObject({
      audioRunId: SPEECH_PROVENANCE.runId,
      model: "openai/gpt-6-sol",
      runId: writerRunId,
    });

    expect(saved.words[0]?.word.pronunciations).toMatchObject([
      {
        model: "openai/gpt-6-sol",
        pronunciation: "RÉNT",
        runId: writerRunId,
        tip: expect.stringContaining("curve a língua"),
        userLanguage: "pt",
      },
    ]);

    expect(saved.sentences.map((row) => [row.sentence.sentence, row.translation])).toStrictEqual([
      [`How much is the rent? ${key}`, "Quanto é o aluguel?"],
      [`Is there a deposit? ${key}`, "Tem caução?"],
      [`Does that include the utilities? ${key}`, "Isso inclui as contas da casa?"],
    ]);

    expect(saved.steps).toHaveLength(13);
    expect(saved.steps.every((step) => step.skillId === skill.id)).toBe(true);

    for (const { content, contractVersion, kind } of saved.steps) {
      expect(() => parseStepContent(kind, content)).not.toThrow();
      expect(contractVersion).toBe(STEP_CONTRACT_VERSION);
    }
  });

  it("writes at its own plan skills' level inside a unit that spans levels, past its untagged finer skills", async () => {
    await aiOrganizationFixture();

    const [chapter, finer, lessonSkill, otherUnitSkill] = await Promise.all([
      libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
      skillFixture({ level: "beginner" }),
      skillFixture({ cefrLevel: "A1", level: "beginner" }),
      skillFixture({ cefrLevel: "A2", level: "beginner" }),
    ]);

    const { lesson, workflowRunId } = await claimLanguageLesson({
      chapterId: chapter.id,
      language: "pt",
    });

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: finer.id }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: lessonSkill.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: lessonSkill.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: otherUnitSkill.id }),
    ]);

    mockDraft(uniqueDraft(crypto.randomUUID()));
    mockClipVoice();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    expect(vi.mocked(generateLanguageLesson).mock.calls[0]?.[0]).toMatchObject({ level: "A1" });
  });

  it("writes at its unit's levels when only untagged finer skills sit on the lesson", async () => {
    await aiOrganizationFixture();

    const [chapter, finer, lowerUnitSkill, upperUnitSkill] = await Promise.all([
      libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
      skillFixture({ level: "beginner" }),
      skillFixture({ cefrLevel: "A2", level: "beginner" }),
      skillFixture({ cefrLevel: "B1", level: "intermediate" }),
    ]);

    const { lesson, workflowRunId } = await claimLanguageLesson({
      chapterId: chapter.id,
      language: "pt",
    });

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: finer.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: lowerUnitSkill.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: upperUnitSkill.id }),
    ]);

    mockDraft(uniqueDraft(crypto.randomUUID()));
    mockClipVoice();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    expect(vi.mocked(generateLanguageLesson).mock.calls[0]?.[0]).toMatchObject({ level: "A2–B1" });
  });

  it("keeps a lesson's guide, romanization and recording when another lesson teaches another reading", async () => {
    await aiOrganizationFixture();
    mockSession(crypto.randomUUID());
    mockClipVoice();

    const suffix = crypto.randomUUID().replaceAll(/[^a-z]/gu, "");

    async function pair(
      targetLanguage: string,
      text: string,
      first: string,
      second: string,
      ipa: string[],
      meanings: [string, string],
    ) {
      const word = text + suffix;

      async function publish(guide: string, notation?: string) {
        const { lesson, workflowRunId } = await claimLanguageLesson({
          language: "pt",
          targetLanguage,
        });

        const draft = uniqueDraft(crypto.randomUUID());
        const [entry, ...rest] = draft.words;

        mockDraft({
          ...draft,
          words: [
            {
              ...entry!,
              pronunciation: guide,
              readingIpa: notation ?? ipa[guide === first ? 0 : 1] ?? null,
              romanization: targetLanguage === "zh" ? guide : null,
              tip: guide,
              translation: meanings[guide === first ? 0 : 1],
              word,
            },
            ...rest,
          ],
        });

        await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

        return async () => {
          const card = await playedExercise(
            lesson.id,
            ({ exercise }) => exercise.word?.word === word,
          );

          return {
            lessonId: lesson.id,
            ...card.exercise.word,
            tip: card.wordHints?.pronunciationTip,
          };
        };
      }

      const earlier = await publish(first);
      const before = await earlier();
      const later = await publish(second);
      const after = await later();

      const repeat = await publish(
        first,
        ipa[0] && `/${ipa[0].replaceAll("ɹ", "r").replaceAll("ː", "").replace("æ", "æ.ˌ")}/`,
      );

      const repeated = await repeat();

      expect.soft(repeated.audioUrl).toBe(before.audioUrl);
      expect.soft(repeated.id).toBe(before.id);
      expect.soft(await earlier()).toStrictEqual(before);

      expect
        .soft(before)
        .toMatchObject({ audioUrl: expect.any(String), pronunciation: first, tip: first });

      expect
        .soft(after)
        .toMatchObject({ audioUrl: expect.any(String), pronunciation: second, tip: second });

      expect.soft(after.audioUrl).not.toBe(before.audioUrl);

      const practiced = await loadPracticeWords({
        learnerLanguage: "pt",
        lessonId: after.lessonId,
        targetLanguage,
        words: [{ heard: null, status: "missed", text: word }],
      });

      expect
        .soft(practiced)
        .toMatchObject([{ audioUrl: after.audioUrl, respelling: second, tip: second }]);

      const review = await findPronunciationReviewWords({
        lessonId: after.lessonId,
        missedIn: null,
        targetLanguage,
        words: [word],
      });

      expect.soft(review?.rows).toMatchObject([{ id: after.id }]);

      expect
        .soft([before.romanization, after.romanization])
        .toStrictEqual(targetLanguage === "zh" ? [first, second] : [null, null]);
    }

    await pair(
      "en",
      "update",
      "ap-DEIT",
      "ÂP-deit",
      ["ʌpˈdeɪt", "ˈʌpdeɪt"],
      ["atualizar", "a atualização"],
    );

    await pair("en", "address", "Á-dres", "a-DRÉS", ["ˈædɹɛs", "əˈdɹɛs"], ["endereço", "abordar"]);
    await pair("zh", "行", "xíng", "háng", ["ɕiŋ˧˥", "xɑŋ˧˥"], ["funcionar", "ramo de negócios"]);
    await pair("en", "lead", "liid", "léd", ["liːd", "lɛd"], ["guiar", "chumbo"]);
  });

  it("shows and plays each lesson's own reading of a line both spell alike", async () => {
    await aiOrganizationFixture();
    mockSession(crypto.randomUUID());
    mockClipVoice();
    const chapter = await libraryChapterFixture({ language: "pt", targetLanguage: "he" });

    // "ma X-ekh?" to a woman and "ma X-kha?" to a man, spelled alike.
    const you = crypto.randomUUID().replaceAll(/[^a-f]/gu, "");

    const spelled = you.replaceAll(/[a-f]/gu, (letter) =>
      "אבגדהו".charAt("abcdef".indexOf(letter)),
    );

    const text = `שלום, מה ${spelled}ך?`;

    async function publish(ending: string, position?: number) {
      const said = `${you}${ending}`;

      const { lesson, workflowRunId } = await claimLanguageLesson({
        language: "pt",
        level: "beginner",
        targetLanguage: "he",
        ...(position !== undefined && { chapterId: chapter.id }),
      });

      if (position !== undefined) {
        await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position });
      }

      const draft = uniqueDraft(crypto.randomUUID());
      const [word, ...words] = draft.words;
      const [line, ...lines] = draft.sentences;

      mockDraft({
        ...draft,
        sentences: [
          { ...line!, distractors: [], romanization: `shalom, ma ${said}?`, sentence: text },
          ...lines,
        ],
        words: [
          { ...word!, readingIpa: ending, romanization: `ma ${said}?`, word: `מה ${spelled}ך?` },
          ...words,
        ],
      });

      await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

      return async () => {
        const built = await playedExercise(
          lesson.id,
          ({ exercise, kind }) => kind === "reading" && exercise.sentence?.sentence === text,
        );

        const tile = built.exercise.wordBankOptions.find(({ word: shown }) =>
          shown.startsWith(spelled),
        );

        const [practiced] = await loadPracticeWords({
          learnerLanguage: "pt",
          lessonId: lesson.id,
          line: { line: text, romanization: `shalom, ma ${said}?` },
          targetLanguage: "he",
          words: [{ heard: null, status: "missed", text: `${spelled}ך` }],
        });

        const review = await findPronunciationReviewWords({
          lessonId: lesson.id,
          missedIn: { line: text, romanization: `shalom, ma ${said}?` },
          targetLanguage: "he",
          words: [`${spelled}ך`],
        });

        return {
          lineClip: built.exercise.sentence?.audioUrl,
          lineId: built.exercise.sentence?.id,
          practicedClip: practiced?.audioUrl,
          reviewedIn: review?.missedIn?.id,
          romanization: built.exercise.sentence?.romanization,
          tile: tile?.romanization,
          tileClip: tile?.audioUrl,
        };
      };
    }

    const toWoman = await publish("ekh", 0);
    const before = await toWoman();
    const toMan = await publish("kha", 1);
    const after = await toMan();
    const again = await publish("ekh");

    await expect(toWoman()).resolves.toStrictEqual(before);
    await expect(again()).resolves.toStrictEqual(before);

    for (const [lesson, said] of [
      [before, `${you}ekh`],
      [after, `${you}kha`],
    ] as const) {
      expect(lesson).toStrictEqual({
        lineClip: expect.any(String),
        lineId: expect.any(String),
        practicedClip: lesson.tileClip,
        reviewedIn: lesson.lineId,
        romanization: `shalom, ma ${said}?`,
        tile: said,
        tileClip: expect.any(String),
      });

      expect(voiceClipWithModel).toHaveBeenCalledWith(
        expect.objectContaining({ reading: { romanization: `shalom, ma ${said}?` }, text }),
      );
    }

    expect(after.lineClip).not.toBe(before.lineClip);
    expect(after.tileClip).not.toBe(before.tileClip);
  });

  it("keeps a silent reading playable and out of a voiced sibling's practice and recording", async () => {
    const organization = await aiOrganizationFixture();
    mockSession(crypto.randomUUID());
    mockClipVoice();
    const draft = uniqueDraft(crypto.randomUUID());
    const [card, ...rest] = draft.words;
    const word = `update${crypto.randomUUID().replaceAll(/[^a-z]/gu, "")}`;

    const original = await wordFixture({
      audioUrl: "https://blob.test/verb.mp3",
      organizationId: organization.id,
      targetLanguage: "en",
      word,
    });

    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });

    mockDraft({
      ...draft,
      words: [
        {
          ...card!,
          pronunciation: "ÂP-deit",
          readingIpa: "ˈʌp.deɪt",
          tip: "ÂP",
          translation: "a atualização",
          word,
        },
        ...rest,
      ],
    });

    vi.mocked(voiceClipWithModel).mockImplementation(async (request) =>
      request.text === word ? { reason: "wrong stress", status: "rejected" } : voicedClip(),
    );

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });
    const [link] = await linksOf(lesson.id);
    const row = await findSilentAudio({ id: link!.wordId, kind: "word" });

    if (!row) {
      throw new Error("Missing silent reading");
    }

    expect(row.reading).toMatchObject({ ipa: "ˈʌpdeɪt", translation: "a atualização" });

    await recordUnvoiceableAudio(row);
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];

    expect(steps).toContainEqual(
      expect.objectContaining({
        exercise: expect.objectContaining({
          word: expect.objectContaining({ audioUrl: null, pronunciation: "ÂP-deit", word }),
        }),
      }),
    );

    await expect(
      loadPracticeWords({
        learnerLanguage: "pt",
        lessonId: lesson.id,
        targetLanguage: "en",
        words: [{ heard: null, status: "missed", text: word }],
      }),
    ).resolves.toMatchObject([{ audioUrl: null, respelling: "ÂP-deit", tip: "ÂP" }]);

    await expect(
      db.query.words.findFirst({ where: { id: original.id } }).then(foundRow),
    ).resolves.toStrictEqual(original);

    await expect(
      db.query.words.findFirst({ where: { id: row.id } }).then(foundRow),
    ).resolves.toMatchObject({ audioFailures: 1, audioUrl: null });
  });

  it("reuses the target language's words, sentences and audio for another language pair", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const rentText = draft.words[0]!.word;

    const voicedRent = await wordFixture({
      audioUrl: "https://blob.test/already-voiced.mp3",
      organizationId: organization.id,
      targetLanguage: "en",
      word: rentText,
    });

    await wordPronunciationFixture({
      pronunciation: "REHNT",
      userLanguage: "pt",
      wordId: voicedRent.id,
    });

    const forPortuguese = await claimLanguageLesson({ language: "pt" });
    const forSpanish = await claimLanguageLesson({ language: "es" });

    mockDraft(draft);
    mockClipVoice();

    await writeAndPublishLanguageLesson({
      lessonId: forPortuguese.lesson.id,
      workflowRunId: forPortuguese.workflowRunId,
    });

    const firstLessonClips = vi.mocked(voiceClipWithModel).mock.calls.map(([call]) => call.text);

    mockDraft({
      ...draft,
      words: draft.words.map((word) => ({ ...word, pronunciation: `es ${word.pronunciation}` })),
    });

    await writeAndPublishLanguageLesson({
      lessonId: forSpanish.lesson.id,
      workflowRunId: forSpanish.workflowRunId,
    });

    const allClips = vi.mocked(voiceClipWithModel).mock.calls.map(([call]) => call.text);

    expect(firstLessonClips).not.toContain(rentText);
    expect(allClips).toStrictEqual(firstLessonClips);

    const [portugueseLinks, spanishLinks] = await Promise.all([
      linksOf(forPortuguese.lesson.id),
      linksOf(forSpanish.lesson.id),
    ]);

    expect(spanishLinks.map((link) => link.wordId)).toStrictEqual(
      portugueseLinks.map((link) => link.wordId),
    );

    expect(portugueseLinks[0]?.wordId).toBe(voicedRent.id);

    const pronunciations = await db.query.wordPronunciations.findMany({
      orderBy: { userLanguage: "asc" },
      where: { wordId: voicedRent.id },
    });

    expect(
      pronunciations.map((row) => [row.userLanguage, row.pronunciation, Boolean(row.tip)]),
    ).toStrictEqual([
      ["es", "es RÉNT", true],
      ["pt", "REHNT", false],
    ]);
  });

  it("preserves existing word readings while correcting the shared sentence", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const base = uniqueDraft(key);
    const [rent, deposit, utilities] = base.words;
    const [question, ...otherSentences] = base.sentences;
    const rentWord = `家賃 ${key}`;
    const depositWord = `敷金 ${key}`;
    const questionText = `家賃はいくらですか ${key}`;

    const draft: Draft = {
      ...base,
      sentences: [
        { ...question!, romanization: `Yachin wa ikura desu ka ${key}`, sentence: questionText },
        ...otherSentences,
      ],
      words: [
        {
          ...rent!,
          pronunciation: "ia-TCHIN",
          readingIpa: null,
          romanization: `yachin ${key}`,
          word: rentWord,
        },
        { ...deposit!, word: depositWord },
        utilities!,
      ],
    };

    const earlier = await libraryLessonFixture({ language: "pt", targetLanguage: "ja" });

    const [savedRent, savedDeposit, savedQuestion] = await Promise.all([
      wordFixture({
        organizationId: organization.id,
        romanization: "yatin",
        targetLanguage: "ja",
        word: rentWord,
      }),
      wordFixture({
        organizationId: organization.id,
        romanization: `shikikin ${key}`,
        targetLanguage: "ja",
        word: depositWord,
      }),
      db
        .insert(tables.sentences)
        .values({
          organizationId: organization.id,
          romanization: "Yachin wa?",
          sentence: questionText,
          targetLanguage: "ja",
        })
        .returning()
        .then(foundRow),
    ]);

    const spoken = { inView: true, language: "ja", prompt: "Quanto é?", targetText: questionText };

    const [said] = await Promise.all([
      libraryStepFixture({
        content: { ...spoken, romanization: "Yachin wa?" },
        kind: "spokenAnswer",
        lessonId: earlier.id,
        sentenceId: savedQuestion.id,
      }),
      db
        .insert(tables.lessonSentences)
        .values({
          explanation: "",
          lessonId: earlier.id,
          model: "test",
          position: 0,
          promptVersion: "test",
          runId: "test",
          sentenceId: savedQuestion.id,
          translation: "Quanto é?",
        }),
    ]);

    const { lesson, workflowRunId } = await claimLanguageLesson({
      language: "pt",
      targetLanguage: "ja",
    });

    mockDraft(draft);
    mockClipVoice();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    await expect(
      db.query.steps.findFirst({ columns: { content: true }, where: { id: said.id } }),
    ).resolves.toMatchObject({ content: { romanization: `yachin wa ikura desu ka ${key}` } });

    const [words, sentence] = await Promise.all([
      db.query.words.findMany({ where: { id: { in: [savedRent.id, savedDeposit.id] } } }),
      db.query.sentences.findFirst({ where: { id: savedQuestion.id } }).then(foundRow),
    ]);

    expect(Object.fromEntries(words.map((row) => [row.id, row.romanization]))).toStrictEqual({
      [savedDeposit.id]: `shikikin ${key}`,
      [savedRent.id]: "yatin",
    });

    expect(sentence.romanization).toBe(`yachin wa ikura desu ka ${key}`);

    const next = await libraryLessonFixture({ language: "pt", targetLanguage: "ja" });

    await expect(
      loadPracticeWords({
        learnerLanguage: "pt",
        lessonId: next.id,
        targetLanguage: "ja",
        words: [{ heard: null, status: "missed", text: rentWord }],
      }),
    ).resolves.toMatchObject([{ audioUrl: expect.any(String), respelling: "ia-TCHIN" }]);

    const review = await findPronunciationReviewWords({
      lessonId: next.id,
      missedIn: null,
      targetLanguage: "ja",
      words: [rentWord],
    });

    const [link] = await linksOf(lesson.id);

    expect(review?.rows).toMatchObject([{ id: savedRent.id }]);
    expect(link?.wordId).toBe(savedRent.id);
  });

  it("sounds out a wrong tile that came from an earlier lesson's line", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID().slice(0, 8);
    const borrowed = `なん${key}`;

    const [chapter, line] = await Promise.all([
      libraryChapterFixture({ language: "pt", targetLanguage: "ja" }),
      sentenceFixture({
        organizationId: organization.id,
        romanization: "namae nan",
        sentence: `なまえ ${borrowed}`,
        targetLanguage: "ja",
      }),
    ]);

    const [earlier, { lesson, workflowRunId }] = await Promise.all([
      libraryLessonFixture({ homeChapterId: chapter.id, language: "pt", targetLanguage: "ja" }),
      claimLanguageLesson({ chapterId: chapter.id, language: "pt", targetLanguage: "ja" }),
    ]);

    await Promise.all([
      ...[earlier.id, lesson.id].map((lessonId, position) =>
        chapterLessonFixture({ chapterId: chapter.id, lessonId, position }),
      ),
      db
        .insert(tables.lessonSentences)
        .values({
          explanation: "",
          lessonId: earlier.id,
          model: "test",
          position: 0,
          promptVersion: "test",
          runId: workflowRunId,
          sentenceId: line.id,
          translation: "Qual é o nome?",
        }),
    ]);

    const base = uniqueDraft(key);
    const [question, ...others] = base.sentences;

    mockDraft({ ...base, sentences: [{ ...question!, distractors: [borrowed] }, ...others] });
    mockClipVoice();
    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    await expect(db.query.words.findFirst({ where: { word: borrowed } })).resolves.toMatchObject({
      romanization: "nan",
    });
  });

  it("writes Serbian romanization from the Cyrillic text and never stores Serbian in Latin letters", async () => {
    const organization = await aiOrganizationFixture();
    const key = randomSerbianKey();
    const base = uniqueDraft(key);
    const [rent, deposit, utilities] = base.words;
    const [first, second] = base.sentences;
    const rentWord = `кирија ${key}`;

    const draft: Draft = {
      ...base,
      sentences: [
        {
          ...first!,
          distractors: ["су"],
          romanization: "Kolko je",
          sentence: `Колико је кирија ${key}?`,
        },
        { ...second!, distractors: ["си"], romanization: null, sentence: `Где је стан ${key}` },
      ],
      words: [
        { ...rent!, distractors: ["plata"], romanization: "kirja", word: rentWord },
        { ...deposit!, distractors: [`плата ${key}`], romanization: null, word: `депозит ${key}` },
        {
          ...utilities!,
          distractors: [`струја ${key}`],
          romanization: null,
          word: `рачуни ${key}`,
        },
      ],
    };

    const savedRent = await wordFixture({
      organizationId: organization.id,
      romanization: "kirja",
      targetLanguage: "sr",
      word: rentWord,
    });

    const { lesson, workflowRunId } = await claimLanguageLesson({
      language: "en",
      targetLanguage: "sr",
    });

    mockDraft(draft);
    mockClipVoice();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const saved = foundRow(
      await db.query.lessons.findFirst({
        where: { id: lesson.id },
        with: {
          sentences: { with: { sentence: true } },
          steps: { where: { kind: "spokenAnswer" } },
          words: { with: { word: true } },
        },
      }),
    );

    const latin = toSerbianLatin(key);

    expect(
      Object.fromEntries(saved.words.map(({ word }) => [word.word, word.romanization])),
    ).toStrictEqual({
      [`депозит ${key}`]: `depozit ${latin}`,
      [rentWord]: `kirija ${latin}`,
      [`рачуни ${key}`]: `računi ${latin}`,
    });

    expect(saved.words.find(({ word }) => word.id === savedRent.id)).toBeDefined();

    expect(saved.sentences.map(({ sentence }) => sentence.romanization)).toStrictEqual(
      expect.arrayContaining([`Gde je stan ${latin}`, `Koliko je kirija ${latin}?`]),
    );

    await expect(
      db.query.words.findFirst({
        where: { organizationId: organization.id, targetLanguage: "sr", word: "plata" },
      }),
    ).resolves.toBeUndefined();

    expect(saved.steps.every((step) => JSON.stringify(step.content).includes(latin))).toBe(true);
  });

  it("voices each word a reading tile shows once, and leaves fill-in-the-blank tiles silent", async () => {
    const organization = await aiOrganizationFixture();
    const key = `ka${crypto.randomUUID()}`;
    const draft = uniqueDraft(key);

    const unvoicedVariant = await wordFixture({
      organizationId: organization.id,
      targetLanguage: "en",
      word: `K${key.slice(1)}`,
    });

    const sentenceWord = await wordFixture({
      audioUrl: "https://blob.test/sentence-word.mp3",
      organizationId: organization.id,
      targetLanguage: "en",
      word: key.toUpperCase(),
    });

    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    mockDraft(draft);
    mockClipVoice();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const voiced = vi
      .mocked(voiceClipWithModel)
      .mock.calls.map(([call]) => call.text.toLowerCase());

    expect(voiced).not.toContain(key);
    expect(voiced).not.toContain("be");

    const caseVariants = await db.query.words.findMany({
      where: { targetLanguage: "en", word: { ilike: key } },
    });

    expect(Object.fromEntries(caseVariants.map((row) => [row.id, row.audioUrl]))).toStrictEqual({
      [sentenceWord.id]: sentenceWord.audioUrl,
      [unvoicedVariant.id]: null,
    });

    mockSession(crypto.randomUUID());
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];
    const exercises = steps.flatMap((step) => ("exercise" in step ? [step.exercise] : []));

    const tilesOf = (kind: "fillBlank" | "listening" | "reading") =>
      exercises
        .filter((exercise) => exercise.kind === kind)
        .flatMap((exercise) =>
          kind === "fillBlank" ? exercise.fillBlankOptions : exercise.wordBankOptions,
        );

    const readingTiles = tilesOf("reading");

    expect(readingTiles.map((tile) => tile.word)).toStrictEqual(
      expect.arrayContaining(["How", "much", key, "many", "include", "the", "rent?"]),
    );

    expect(
      tilesOf("fillBlank")
        .map((tile) => tile.word)
        .toSorted(),
    ).toStrictEqual(["are", "be", "is"]);

    expect(readingTiles.filter((tile) => !tile.audioUrl)).toStrictEqual([]);
    expect(tilesOf("fillBlank").filter((tile) => tile.audioUrl)).toStrictEqual([]);

    expect(readingTiles.find((tile) => tile.word === key)?.audioUrl).toBe(sentenceWord.audioUrl);

    const phraseWords = await db.query.words.findMany({
      where: {
        OR: ["the", "rent"].map((word) => ({ word: { ilike: word } })),
        audioUrl: { isNotNull: true },
        organizationId: organization.id,
        targetLanguage: "en",
      },
    });

    expect(new Set(phraseWords.map((row) => row.word.toLowerCase()))).toStrictEqual(
      new Set(["the", "rent"]),
    );

    expect(tilesOf("listening").length).toBeGreaterThan(0);
    expect(tilesOf("listening").filter((tile) => tile.audioUrl)).toStrictEqual([]);
  });

  it("teaches a word in its own case when a word bank voiced it in another", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const taught = `Sie-${key}`;
    const bankTile = `Ich-${key}`;

    const [voicedSie, voicedIch] = await Promise.all(
      [taught, bankTile].map((word) =>
        wordFixture({
          audioUrl: `https://blob.test/${word.toLowerCase()}.mp3`,
          organizationId: organization.id,
          targetLanguage: "en",
          word: word.toLowerCase(),
        }),
      ),
    );

    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    const [firstSentence, ...otherSentences] = draft.sentences;
    const [firstWord, ...otherWords] = draft.words;

    mockDraft({
      ...draft,
      sentences: [{ ...firstSentence!, sentence: `${bankTile} is the rent?` }, ...otherSentences],
      words: [{ ...firstWord!, word: taught }, ...otherWords],
    });

    mockClipVoice();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    mockSession(crypto.randomUUID());
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];
    const exercises = steps.flatMap((step) => ("exercise" in step ? [step.exercise] : []));

    expect(exercises.find((exercise) => exercise.kind === "vocabulary")?.word?.word).toBe(taught);

    const voiced = vi.mocked(voiceClipWithModel).mock.calls.map(([call]) => call.text);

    expect(voiced).toContain(taught);
    expect(voiced.map((text) => text.toLowerCase())).not.toContain(bankTile.toLowerCase());

    const ichTiles = exercises.flatMap((exercise) =>
      exercise.kind === "reading"
        ? exercise.wordBankOptions.filter((tile) => tile.word === bankTile)
        : [],
    );

    expect(ichTiles.map((tile) => tile.audioUrl)).toStrictEqual([voicedIch!.audioUrl]);

    const rows = await db.query.words.findMany({
      where: { targetLanguage: "en", word: { ilike: taught } },
    });

    expect(rows.map((row) => row.word).toSorted()).toStrictEqual([taught, voicedSie!.word]);
  });

  it("tells a beginner's writer which of the course's first lessons it is and what its chapter showed", async () => {
    await aiOrganizationFixture();
    const key = crypto.randomUUID();

    const [course, opening, second] = await Promise.all([
      courseFixture({ language: "pt", targetLanguage: "en" }),
      libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
      libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
    ]);

    await Promise.all(
      [opening, second].map(async (chapter, position) => {
        await db
          .update(tables.chapters)
          .set({ homeCourseId: course.id })
          .where(eq(tables.chapters.id, chapter.id))
          .returning();

        await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position });
      }),
    );

    const draft = uniqueDraft(key);
    const words = draft.words.map(({ word }) => word);

    await expect(writeInChapter(opening.id, 0, draft)).resolves.toMatchObject({
      chapterLines: [],
      chapterWords: [],
      firstLesson: 1,
      knownWords: [],
    });

    await expect(writeInChapter(opening.id, 1, uniqueDraft())).resolves.toMatchObject({
      chapterLines: draft.sentences.map(({ sentence }) => sentence),
      chapterWording: [
        ...draft.words.map(({ pronunciation, translation, word }) => ({
          pronunciation,
          romanization: null,
          text: word,
          translation,
        })),
        ...draft.sentences.map(({ explanation, sentence, translation }) => ({
          explanation,
          romanization: null,
          text: sentence,
          translation,
        })),
      ],
      chapterWords: words,
      firstLesson: 2,
      knownWords: [],
    });

    await expect(writeInChapter(second.id, 0, uniqueDraft())).resolves.toMatchObject({
      chapterWords: [],
      chaptersBefore: 1,
      firstLesson: null,
      knownWords: expect.arrayContaining(words),
    });
  });

  it("never opens on hello for someone who already talks, whose chapter is written alone", async () => {
    await aiOrganizationFixture();

    const [course, chapter, skill] = await Promise.all([
      courseFixture({ language: "pt", targetLanguage: "en" }),
      libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
      skillFixture({ cefrLevel: "A2", language: "pt" }),
    ]);

    await db
      .update(tables.chapters)
      .set({ homeCourseId: course.id })
      .where(eq(tables.chapters.id, chapter.id))
      .returning();

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    ]);

    await expect(writeInChapter(chapter.id, 0, uniqueDraft())).resolves.toMatchObject({
      firstLesson: null,
      level: "A2",
    });
  });

  it("doesn't teach words the unit's earlier lessons taught", async () => {
    await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const chapter = await libraryChapterFixture({ language: "pt", targetLanguage: "en" });

    const earlier = await claimLanguageLesson({ chapterId: chapter.id, language: "pt" });
    await chapterLessonFixture({ chapterId: chapter.id, lessonId: earlier.lesson.id, position: 0 });
    mockDraft({ ...draft, words: draft.words.slice(0, 1) });
    mockClipVoice();

    await writeAndPublishLanguageLesson({
      lessonId: earlier.lesson.id,
      workflowRunId: earlier.workflowRunId,
    });

    const later = await claimLanguageLesson({ chapterId: chapter.id, language: "pt" });
    await chapterLessonFixture({ chapterId: chapter.id, lessonId: later.lesson.id, position: 1 });
    mockDraft(draft);

    await writeAndPublishLanguageLesson({
      lessonId: later.lesson.id,
      workflowRunId: later.workflowRunId,
    });

    expect(vi.mocked(generateLanguageLesson).mock.calls[1]?.[0].chapterWords).toStrictEqual([
      draft.words[0]!.word,
    ]);

    const laterWords = await db.query.lessonWords.findMany({
      where: { lessonId: later.lesson.id },
      with: { word: true },
    });

    expect(laterWords.map((row) => row.word.word)).not.toContain(draft.words[0]!.word);
  });

  it.each([
    {
      problem: "too few sentences",
      written: (draft: Draft): Draft => ({ ...draft, sentences: draft.sentences.slice(0, 1) }),
    },
    {
      problem: "a grammar tip with no usable step",
      written: (draft: Draft): Draft => ({
        ...draft,
        tip: {
          ...draft.tip,
          steps: draft.tip.steps.map((step) => ({ ...step, translation: " " })),
        },
      }),
    },
  ])("holds back a draft with $problem and ends the claim as failed", async ({ written }) => {
    await aiOrganizationFixture();
    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });

    mockDraft(written(uniqueDraft(crypto.randomUUID())));

    await expect(
      writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId }),
    ).resolves.toStrictEqual({ status: "heldBack" });

    const saved = foundRow(
      await db.query.lessons.findFirst({ where: { id: lesson.id }, with: { steps: true } }),
    );

    expect(saved.contentStatus).toBe("failed");
    expect(saved.steps).toHaveLength(0);
  });
});
