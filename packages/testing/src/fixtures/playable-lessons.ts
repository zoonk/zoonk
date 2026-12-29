import { randomUUID } from "node:crypto";
import { type LessonIcon, db, foundRow, tables } from "@zoonk/db";
import { fixtureProvenance } from "./_utils/fixture-attrs";
import { type LessonAttrs, libraryLessonFixture } from "./library-lessons";
import { organizationFixture } from "./orgs";
import {
  type PlayableStepKind,
  TEACHING_LESSON_STEPS,
  playableStepContent,
} from "./playable-step-contents";

type PlayableStepAttrs = {
  content?: object;
  kind: PlayableStepKind;
  /** Core's saved marks (`savedStepMarksSchema`). */
  marks?: object;
  mediaAssetId?: string | null;
  skillId?: string | null;
};

export async function playableLessonFixture({
  lesson,
  steps = TEACHING_LESSON_STEPS,
}: { lesson?: LessonAttrs; steps?: (PlayableStepAttrs | PlayableStepKind)[] } = {}) {
  const created = await libraryLessonFixture({
    contentStatus: "completed",
    specStatus: "completed",
    ...lesson,
  });

  const entries = steps.map((step) => (typeof step === "string" ? { kind: step } : step));

  if (entries.length > 0) {
    await db
      .insert(tables.steps)
      .values(
        entries.map((entry, position) => ({
          content: entry.content ?? playableStepContent[entry.kind],
          kind: entry.kind,
          lessonId: created.id,
          marks: entry.marks,
          mediaAssetId: entry.mediaAssetId ?? null,
          position,
          skillId: entry.skillId ?? null,
          ...fixtureProvenance(),
        })),
      );
  }

  const createdSteps = await db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId: created.id },
  });

  return { lesson: created, steps: createdSteps };
}

/** A drawn icon; its files don't exist, since clients treat icons as decoration. */
export async function lessonIconFixture(attrs: Partial<LessonIcon> = {}) {
  const key = randomUUID();

  return db
    .insert(tables.lessonIcons)
    .values({
      generatedAt: new Date(),
      model: "openai/gpt-image-2.5-flare",
      name: `test icon ${key}`,
      promptVersion: "icon-style-v1-test",
      runId: "test",
      smallUrl: `https://example.test/icons/${key}-96.webp`,
      status: "completed",
      styleVersion: 1,
      tags: ["test"],
      url: `https://example.test/icons/${key}-256.webp`,
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

function savedMarks(marks: {
  example?: string;
  iconId?: string;
  ideaIndex: number;
  underline?: string;
}) {
  return {
    example: marks.example ?? null,
    iconId: marks.iconId ?? null,
    iconPending: false,
    ideaIndex: marks.ideaIndex,
    underline: marks.underline ?? null,
  };
}

/**
 * A tagged lesson with its icons drawn: a map whose ideas have `about` lines and icons, and
 * screens with their idea, an underline, an example and an icon.
 */
export async function markedPlayableLessonFixture({ lesson }: { lesson?: LessonAttrs } = {}) {
  const [cloud, nucleus, planet] = await Promise.all([
    lessonIconFixture({ name: `electron cloud ${randomUUID()}`, tags: ["electron", "cloud"] }),
    lessonIconFixture({ name: `atom nucleus ${randomUUID()}`, tags: ["atom", "nucleus"] }),
    lessonIconFixture({ name: `planet ${randomUUID()}`, tags: ["planet", "orbit"] }),
  ]);

  const created = await playableLessonFixture({
    lesson: {
      summary: {
        ideas: [
          {
            about: "What the electron does around the nucleus",
            iconId: cloud.id,
            label: "A cloud, not an orbit",
            text: "The electron spreads around the nucleus as a cloud of chances, not along a path.",
          },
          {
            about: "How to read the cloud",
            iconId: nucleus.id,
            label: "Reading the cloud",
            text: "The darker the cloud, the likelier the electron is there.",
          },
        ],
        shape: "hub",
      },
      ...lesson,
    },
    steps: [
      { kind: "hook", marks: savedMarks({ ideaIndex: 0 }) },
      {
        kind: "explanation",
        marks: savedMarks({
          example: "The electron doesn't circle the nucleus like a planet.",
          iconId: planet.id,
          ideaIndex: 0,
          underline: "a map of where it might be",
        }),
      },
      {
        kind: "workedExample",
        marks: savedMarks({ ideaIndex: 1, underline: "darkest just around the nucleus" }),
      },
      { kind: "check", marks: savedMarks({ ideaIndex: 1 }) },
    ],
  });

  return { ...created, icons: { cloud, nucleus, planet } };
}

export async function languageLessonFixture({
  language = "pt",
  sentenceAudioUrl = null,
  sentenceText = "How much is the rent?",
  sentenceTranslation = "Quanto é o aluguel?",
  wordText = "rent",
  wordTranslation = "aluguel",
}: {
  language?: string;
  sentenceAudioUrl?: string | null;
  sentenceText?: string;
  sentenceTranslation?: string;
  wordText?: string;
  wordTranslation?: string;
} = {}) {
  const organization = await organizationFixture();

  const [lesson, word, sentence] = await Promise.all([
    libraryLessonFixture({ contentStatus: "completed", language, targetLanguage: "en" }),
    db
      .insert(tables.words)
      .values({ organizationId: organization.id, targetLanguage: "en", word: wordText })
      .returning()
      .then(foundRow),
    db
      .insert(tables.sentences)
      .values({
        audioUrl: sentenceAudioUrl,
        organizationId: organization.id,
        sentence: sentenceText,
        targetLanguage: "en",
      })
      .returning()
      .then(foundRow),
  ]);

  await Promise.all([
    db
      .insert(tables.wordPronunciations)
      .values({
        pronunciation: "rént",
        tip: "O r do começo é suave, não como em rato.",
        userLanguage: language,
        wordId: word.id,
      }),
    db
      .insert(tables.lessonWords)
      .values({
        distractors: ["deposit", "bill"],
        lessonId: lesson.id,
        note: "Não confunda com renda, que é income.",
        position: 0,
        translation: wordTranslation,
        wordId: word.id,
        ...fixtureProvenance(),
      }),
    db
      .insert(tables.lessonSentences)
      .values({
        distractors: ["are", "many"],
        explanation: "How much vem antes do verbo, como quanto em português.",
        lessonId: lesson.id,
        ordersOwedAt: null,
        position: 0,
        sentenceId: sentence.id,
        translation: sentenceTranslation,
        translationDistractors: ["renda", "custa"],
        ...fixtureProvenance(),
      }),
    db.insert(tables.steps).values(
      [
        { kind: "vocabulary" as const, sentenceId: null, wordId: word.id },
        { kind: "translation" as const, sentenceId: null, wordId: word.id },
        { kind: "reading" as const, sentenceId: sentence.id, wordId: null },
        { kind: "listening" as const, sentenceId: sentence.id, wordId: null },
        {
          content: {
            language: "en",
            prompt: "Pergunte quanto é o aluguel.",
            targetText: sentenceText,
            translation: sentenceTranslation,
          },
          kind: "spokenAnswer" as const,
          sentenceId: sentence.id,
          wordId: null,
        },
      ].map((step, position) => ({
        content: {},
        ...step,
        lessonId: lesson.id,
        position,
        ...fixtureProvenance(),
      })),
    ),
  ]);

  const steps = await db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId: lesson.id },
  });

  return { lesson, sentence, steps, word };
}
