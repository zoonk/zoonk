import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { generateLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson";
import { prisma } from "@zoonk/db";
import {
  chapterSkillFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { wordFixture, wordPronunciationFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { mockSession } from "../../_test-utils/mock-session";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { STEP_CONTRACT_VERSION, parseStepContent } from "../steps/contract/step-contract";
import { languageLessonDraft } from "./_test-utils/language-lesson-draft";
import {
  publishLanguageLessonDraft,
  writeLanguageLessonDraft,
} from "./write-language-lesson-content";

type Draft = ReturnType<typeof languageLessonDraft>;

async function writeAndPublishLanguageLesson(
  input: Parameters<typeof writeLanguageLessonDraft>[0],
) {
  const written = await writeLanguageLessonDraft(input);

  if (written.status !== "drafted") {
    return written;
  }

  const published = await publishLanguageLessonDraft({ ...input, draft: written.draft });
  return { status: published ? "published" : "notClaimed" };
}

function linksOf(lessonId: string) {
  return prisma.lessonWord.findMany({ orderBy: { position: "asc" }, where: { lessonId } });
}

function uniqueDraft(key: string): Draft {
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

function mockDraft(draft: Draft, runId: string = crypto.randomUUID()) {
  vi.mocked(generateLanguageLesson).mockResolvedValueOnce({
    data: draft,
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-sol",
      promptVersion: "test-prompt",
      provider: "openai",
      requestedModel: "openai/gpt-6-sol",
      runId,
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

const SPEECH_PROVENANCE = {
  generatedAt: new Date().toISOString(),
  latencyMs: 900,
  model: "google/gemini-3.8-flash-tts",
  promptVersion: "speech-v1",
  provider: "vertex",
  requestedModel: "google/gemini-3.8-flash-tts",
  runId: "speech-run",
  usage: {},
};

function mockAudio() {
  storeBlobUploads();

  vi.mocked(generateLanguageAudio).mockResolvedValue({
    data: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 900,
      format: "mp3",
      provenance: SPEECH_PROVENANCE,
    },
    error: null,
  });
}

async function claimLanguageLesson(attrs: {
  language: string;
  chapterId?: string;
  targetLanguage?: string;
}) {
  const lesson = await libraryLessonFixture({
    canDo: "Ask how much the rent is",
    description: "Ask about the rent and the deposit",
    language: attrs.language,
    targetLanguage: attrs.targetLanguage ?? "en",
    title: "Asking about the rent",
    ...(attrs.chapterId ? { homeChapterId: attrs.chapterId } : {}),
  });

  const workflowRunId = crypto.randomUUID();
  await claimLibraryGeneration({ id: lesson.id, target: "lessonContent", workflowRunId });

  return { lesson, workflowRunId };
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
      prisma.lessonQualityDecision.findMany({ where: { lessonId: lesson.id } });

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
    mockDraft(uniqueDraft(key), writerRunId);
    mockAudio();

    const result = await writeAndPublishLanguageLesson({
      lessonId: lesson.id,
      speed: "fast",
      workflowRunId,
    });

    expect(result).toStrictEqual({ status: "published" });

    expect(vi.mocked(generateLanguageLesson).mock.calls[0]?.[0]).toMatchObject({
      learnerLanguage: "pt",
      lessonCanDo: "Ask how much the rent is",
      level: "A1–A2",
      speed: "fast",
      targetLanguage: "en",
      unitCanDos: ["Alugar um apartamento"],
      unitTitle: "Alugando um apartamento",
    });

    const saved = await prisma.lesson.findUniqueOrThrow({
      include: {
        sentences: { include: { sentence: true }, orderBy: { position: "asc" } },
        steps: { orderBy: { position: "asc" } },
        words: {
          include: { word: { include: { pronunciations: true } } },
          orderBy: { position: "asc" },
        },
      },
      where: { id: lesson.id },
    });

    expect(saved).toMatchObject({ contentStatus: "completed" });
    expect(saved.sentences).toHaveLength(3);
    expect(saved.sentences.every((row) => row.ordersOwedAt !== null)).toBe(true);

    expect(saved.summary).toStrictEqual({
      ideas: [
        { text: "'How much is the rent?' pergunta o valor do aluguel." },
        { text: "'Deposit' é a caução." },
      ],
    });

    expect(saved.words[0]).toMatchObject({
      distractors: [`income ${key}`, `salary ${key}`],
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
      [`Utilities are included ${key}`, "As contas estão incluídas"],
    ]);

    expect(saved.steps).toHaveLength(15);
    expect(saved.steps.every((step) => step.skillId === skill.id)).toBe(true);

    for (const { content, contractVersion, kind } of saved.steps) {
      expect(() => parseStepContent(kind, content)).not.toThrow();
      expect(contractVersion).toBe(STEP_CONTRACT_VERSION);
    }

    const distractorWord = await prisma.word.findFirstOrThrow({ where: { word: `income ${key}` } });

    expect(distractorWord.audioUrl).toContain("blob.test");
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
    mockAudio();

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
    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    expect(vi.mocked(generateLanguageLesson).mock.calls[0]?.[0]).toMatchObject({ level: "A2–B1" });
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
    mockAudio();

    await writeAndPublishLanguageLesson({
      lessonId: forPortuguese.lesson.id,
      workflowRunId: forPortuguese.workflowRunId,
    });

    const firstLessonClips = vi.mocked(generateLanguageAudio).mock.calls.map(([call]) => call.text);

    mockDraft({
      ...draft,
      words: draft.words.map((word) => ({ ...word, pronunciation: `es ${word.pronunciation}` })),
    });

    await writeAndPublishLanguageLesson({
      lessonId: forSpanish.lesson.id,
      workflowRunId: forSpanish.workflowRunId,
    });

    const allClips = vi.mocked(generateLanguageAudio).mock.calls.map(([call]) => call.text);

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

    const pronunciations = await prisma.wordPronunciation.findMany({
      orderBy: { userLanguage: "asc" },
      where: { wordId: voicedRent.id },
    });

    expect(
      pronunciations.map((row) => [row.userLanguage, row.pronunciation, Boolean(row.tip)]),
    ).toStrictEqual([
      ["es", "es RÉNT", true],
      ["pt", "RÉNT", true],
    ]);
  });

  it("replaces a word's saved guide and tip with the ones the new lesson wrote together", async () => {
    const organization = await aiOrganizationFixture();
    const draft = uniqueDraft(crypto.randomUUID());
    const [rent, deposit] = draft.words;

    const [savedRent, savedDeposit] = await Promise.all(
      [rent!, deposit!].map((word) =>
        wordFixture({ organizationId: organization.id, targetLanguage: "en", word: word.word }),
      ),
    );

    await Promise.all([
      wordPronunciationFixture({
        pronunciation: "REHNT",
        userLanguage: "pt",
        wordId: savedRent!.id,
      }),
      wordPronunciationFixture({
        pronunciation: "di-PÓ-zi-ti",
        tip: "Não acrescente um 'i' depois do t.",
        userLanguage: "pt",
        wordId: savedDeposit!.id,
      }),
    ]);

    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    const writerRunId = crypto.randomUUID();
    mockDraft(draft, writerRunId);
    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const pronunciations = await prisma.wordPronunciation.findMany({
      where: { wordId: { in: [savedRent!.id, savedDeposit!.id] } },
    });

    expect(
      Object.fromEntries(
        pronunciations.map((row) => [row.wordId, [row.pronunciation, row.tip, row.runId]]),
      ),
    ).toStrictEqual({
      [savedDeposit!.id]: [deposit!.pronunciation, null, writerRunId],
      [savedRent!.id]: [rent!.pronunciation, rent!.tip, writerRunId],
    });
  });

  it("replaces a saved romanization with the new lesson's and keeps it when the lesson has none", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const base = uniqueDraft(key);
    const [rent, deposit, utilities] = base.words;
    const [question, ...otherSentences] = base.sentences;
    const rentWord = `кирија ${key}`;
    const depositWord = `депозит ${key}`;
    const questionText = `Колика је кирија? ${key}`;

    const draft: Draft = {
      ...base,
      sentences: [
        { ...question!, romanization: `Kolika je kirija? ${key}`, sentence: questionText },
        ...otherSentences,
      ],
      words: [
        { ...rent!, romanization: `kirija ${key}`, word: rentWord },
        { ...deposit!, word: depositWord },
        utilities!,
      ],
    };

    const [savedRent, savedDeposit, savedQuestion] = await Promise.all([
      wordFixture({
        organizationId: organization.id,
        romanization: "kirja",
        targetLanguage: "sr",
        word: rentWord,
      }),
      wordFixture({
        organizationId: organization.id,
        romanization: `depozit ${key}`,
        targetLanguage: "sr",
        word: depositWord,
      }),
      prisma.sentence.create({
        data: {
          organizationId: organization.id,
          romanization: "Kolko je kirja?",
          sentence: questionText,
          targetLanguage: "sr",
        },
      }),
    ]);

    const { lesson, workflowRunId } = await claimLanguageLesson({
      language: "pt",
      targetLanguage: "sr",
    });

    mockDraft(draft);
    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const [words, sentence] = await Promise.all([
      prisma.word.findMany({ where: { id: { in: [savedRent.id, savedDeposit.id] } } }),
      prisma.sentence.findUniqueOrThrow({ where: { id: savedQuestion.id } }),
    ]);

    expect(Object.fromEntries(words.map((row) => [row.id, row.romanization]))).toStrictEqual({
      [savedDeposit.id]: `depozit ${key}`,
      [savedRent.id]: `kirija ${key}`,
    });

    expect(sentence.romanization).toBe(`Kolika je kirija? ${key}`);
  });

  it("saves no romanization for text in Latin letters, though its language is usually written in another script", async () => {
    await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const base = uniqueDraft(key);
    const [rent, ...otherWords] = base.words;
    const cyrillicWord = `кирија ${key}`;

    const draft: Draft = {
      ...base,
      sentences: base.sentences.map((sentence) => ({
        ...sentence,
        romanization: sentence.sentence,
      })),
      words: [
        { ...rent!, romanization: `kirija ${key}`, word: cyrillicWord },
        ...otherWords.map((word) => ({ ...word, romanization: word.word })),
      ],
    };

    const { lesson, workflowRunId } = await claimLanguageLesson({
      language: "en",
      targetLanguage: "sr",
    });

    mockDraft(draft);
    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const saved = await prisma.lesson.findUniqueOrThrow({
      include: {
        sentences: { include: { sentence: true } },
        steps: { where: { kind: "spokenAnswer" } },
        words: { include: { word: true } },
      },
      where: { id: lesson.id },
    });

    expect(
      Object.fromEntries(saved.words.map(({ word }) => [word.word, word.romanization])),
    ).toStrictEqual({
      [cyrillicWord]: `kirija ${key}`,
      ...Object.fromEntries(otherWords.map((word) => [word.word, null])),
    });

    expect(saved.sentences.map(({ sentence }) => sentence.romanization)).toStrictEqual(
      base.sentences.map(() => null),
    );

    expect(saved.steps.length).toBeGreaterThan(0);

    expect(saved.steps.map((step) => step.content)).not.toContainEqual(
      expect.objectContaining({ romanization: expect.anything() }),
    );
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
    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const voiced = vi
      .mocked(generateLanguageAudio)
      .mock.calls.map(([call]) => call.text.toLowerCase());

    expect(voiced).not.toContain(key);
    expect(voiced).not.toContain("be");

    const caseVariants = await prisma.word.findMany({
      where: { targetLanguage: "en", word: { equals: key, mode: "insensitive" } },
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
      expect.arrayContaining(["How", "much", key, "many", "there", "the", "rent?"]),
    );

    expect(
      tilesOf("fillBlank")
        .map((tile) => tile.word)
        .toSorted(),
    ).toStrictEqual(["are", "be", "is"]);

    expect(readingTiles.filter((tile) => !tile.audioUrl)).toStrictEqual([]);
    expect(tilesOf("fillBlank").filter((tile) => tile.audioUrl)).toStrictEqual([]);

    expect(readingTiles.find((tile) => tile.word === key)?.audioUrl).toBe(sentenceWord.audioUrl);

    const phraseWords = await prisma.word.findMany({
      where: {
        OR: ["the", "rent"].map((word) => ({ word: { equals: word, mode: "insensitive" } })),
        audioUrl: { not: null },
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

  it("voices a taught word once when a sentence shows it without its punctuation", async () => {
    await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const taught = `${key}?`;

    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });

    mockDraft({
      ...draft,
      words: [...draft.words.slice(0, 2), { ...draft.words[2]!, word: taught }],
    });

    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const voiced = vi.mocked(generateLanguageAudio).mock.calls.map(([call]) => call.text);

    expect(voiced.filter((text) => [key, taught].includes(text))).toStrictEqual([taught]);

    const row = await prisma.word.findFirstOrThrow({
      where: { targetLanguage: "en", word: taught },
    });

    mockSession(crypto.randomUUID());
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];

    const keyTiles = steps.flatMap((step) =>
      "exercise" in step && step.kind === "reading"
        ? step.exercise.wordBankOptions.filter((tile) => tile.word === key)
        : [],
    );

    expect(keyTiles.length).toBeGreaterThan(0);
    expect(keyTiles.every((tile) => tile.audioUrl === row.audioUrl)).toBe(true);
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
      sentences: [
        { ...firstSentence!, sentence: `${bankTile} ${firstSentence!.sentence}` },
        ...otherSentences,
      ],
      words: [{ ...firstWord!, word: taught }, ...otherWords],
    });

    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    mockSession(crypto.randomUUID());
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];
    const exercises = steps.flatMap((step) => ("exercise" in step ? [step.exercise] : []));

    expect(exercises.find((exercise) => exercise.kind === "vocabulary")?.word?.word).toBe(taught);

    const voiced = vi.mocked(generateLanguageAudio).mock.calls.map(([call]) => call.text);

    expect(voiced).toContain(taught);
    expect(voiced.map((text) => text.toLowerCase())).not.toContain(bankTile.toLowerCase());

    const ichTiles = exercises.flatMap((exercise) =>
      exercise.kind === "reading"
        ? exercise.wordBankOptions.filter((tile) => tile.word === bankTile)
        : [],
    );

    expect(ichTiles.map((tile) => tile.audioUrl)).toStrictEqual([voicedIch!.audioUrl]);

    const rows = await prisma.word.findMany({
      where: { targetLanguage: "en", word: { equals: taught, mode: "insensitive" } },
    });

    expect(rows.map((row) => row.word).toSorted()).toStrictEqual([taught, voicedSie!.word]);
  });

  it("reuses a voiced word whose case differs by the target language's rules", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const tile = `iyi-${key}`;

    const voiced = await wordFixture({
      audioUrl: "https://blob.test/iyi.mp3",
      organizationId: organization.id,
      targetLanguage: "tr",
      word: `İyi-${key}`,
    });

    const { lesson, workflowRunId } = await claimLanguageLesson({
      language: "pt",
      targetLanguage: "tr",
    });

    const [firstSentence, ...otherSentences] = draft.sentences;

    mockDraft({
      ...draft,
      sentences: [{ ...firstSentence!, sentence: `Bu ${tile} ${key}` }, ...otherSentences],
    });

    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    const voicedTexts = vi.mocked(generateLanguageAudio).mock.calls.map(([call]) => call.text);

    expect(voicedTexts).not.toContain(tile);

    mockSession(crypto.randomUUID());
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];

    const tiles = steps.flatMap((step) =>
      "exercise" in step && step.kind === "reading"
        ? step.exercise.wordBankOptions.filter((option) => option.word === tile)
        : [],
    );

    expect(tiles.map((option) => option.audioUrl)).toStrictEqual([voiced.audioUrl]);
  });

  it("voices a word bank tile from the older of two spellings saved at the same moment", async () => {
    const organization = await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const tile = `hello-${key}`;
    const savedAt = new Date();
    const [olderId, newerId] = [crypto.randomUUID(), crypto.randomUUID()].toSorted();

    await wordFixture({
      audioUrl: "https://blob.test/hello-capitalized.mp3",
      createdAt: savedAt,
      id: newerId,
      organizationId: organization.id,
      targetLanguage: "en",
      word: `Hello-${key}`,
    });

    const older = await wordFixture({
      audioUrl: "https://blob.test/hello.mp3",
      createdAt: savedAt,
      id: olderId,
      organizationId: organization.id,
      targetLanguage: "en",
      word: tile,
    });

    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    const [firstSentence, ...otherSentences] = draft.sentences;

    mockDraft({
      ...draft,
      sentences: [
        { ...firstSentence!, sentence: `${tile} ${firstSentence!.sentence}` },
        ...otherSentences,
      ],
    });

    mockAudio();

    await writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId });

    mockSession(crypto.randomUUID());
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = played?.status === "ready" ? played.lesson.steps : [];

    const tiles = steps.flatMap((step) =>
      "exercise" in step && step.kind === "reading"
        ? step.exercise.wordBankOptions.filter((option) => option.word === tile)
        : [],
    );

    expect(tiles.map((option) => option.audioUrl)).toStrictEqual([older.audioUrl]);
  });

  it("doesn't teach words the unit's earlier lessons taught", async () => {
    await aiOrganizationFixture();
    const key = crypto.randomUUID();
    const draft = uniqueDraft(key);
    const chapter = await libraryChapterFixture({ language: "pt", targetLanguage: "en" });

    const earlier = await claimLanguageLesson({ chapterId: chapter.id, language: "pt" });
    await chapterLessonFixture({ chapterId: chapter.id, lessonId: earlier.lesson.id, position: 0 });
    mockDraft({ ...draft, words: draft.words.slice(0, 1) });
    mockAudio();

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

    expect(vi.mocked(generateLanguageLesson).mock.calls[1]?.[0].knownWords).toStrictEqual([
      draft.words[0]!.word,
    ]);

    const laterWords = await prisma.lessonWord.findMany({
      include: { word: true },
      where: { lessonId: later.lesson.id },
    });

    expect(laterWords.map((row) => row.word.word)).not.toContain(draft.words[0]!.word);
  });

  it("holds back a draft with too few sentences and ends the claim as failed", async () => {
    await aiOrganizationFixture();
    const { lesson, workflowRunId } = await claimLanguageLesson({ language: "pt" });
    const draft = uniqueDraft(crypto.randomUUID());

    mockDraft({ ...draft, sentences: draft.sentences.slice(0, 1) });

    await expect(
      writeAndPublishLanguageLesson({ lessonId: lesson.id, workflowRunId }),
    ).resolves.toStrictEqual({ status: "heldBack" });

    const saved = await prisma.lesson.findUniqueOrThrow({
      include: { steps: true },
      where: { id: lesson.id },
    });

    expect(saved.contentStatus).toBe("failed");
    expect(saved.steps).toHaveLength(0);
  });
});
