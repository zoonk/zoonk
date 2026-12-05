import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import {
  listVoicedBankWords,
  normalizeWordKey,
} from "../../player/contracts/build-word-bank-options";
import { saveBankWords } from "./_utils/shared-vocabulary";

export type UnvoicedTileWords = { orgSlug: string; targetLanguage: string; wordIds: string[] };

async function readLesson(lessonId: string) {
  return prisma.lesson.findUnique({
    select: {
      generatedAt: true,
      model: true,
      promptVersion: true,
      runId: true,
      sentences: {
        select: { distractors: true, sentence: { select: { sentence: true } }, sentenceId: true },
      },
      steps: { select: { content: true, kind: true, sentenceId: true } },
      targetLanguage: true,
      words: { select: { word: { select: { word: true } } } },
    },
    where: { id: lessonId },
  });
}

/**
 * Internal workflow bridge. A lesson's reading tiles are voiced when it's written, so a tile its
 * sentences now split differently, after a fix or a change to how Japanese splits, has no word
 * yet. This saves the missing ones and lists every tile word still without a clip, to voice.
 */
export async function saveLessonTileWords({
  lessonId,
}: {
  lessonId: string;
}): Promise<UnvoicedTileWords | null> {
  const lesson = await readLesson(lessonId);
  const targetLanguage = lesson?.targetLanguage;

  if (!lesson || !targetLanguage || !isTTSSupportedLanguage(targetLanguage)) {
    return null;
  }

  const organization = await prisma.organization.findUniqueOrThrow({
    where: { slug: AI_ORG_SLUG },
  });

  const toKey = (word: string) => normalizeWordKey({ language: targetLanguage, word });
  const lessonWordKeys = new Set(lesson.words.map((link) => toKey(link.word.word)));

  const sentences = new Map(
    lesson.sentences.map((link) => [
      link.sentenceId,
      { distractors: link.distractors, sentence: link.sentence.sentence },
    ]),
  );

  const wordIds = await saveBankWords({
    organizationId: organization.id,
    provenance: lesson,
    targetLanguage,
    texts: listVoicedBankWords({ sentences, steps: lesson.steps }).filter(
      (word) => !lessonWordKeys.has(toKey(word)),
    ),
  });

  const unvoiced = await prisma.word.findMany({
    select: { id: true },
    where: { audioUrl: null, id: { in: [...new Set(wordIds.values())] } },
  });

  return { orgSlug: organization.slug, targetLanguage, wordIds: unvoiced.map((word) => word.id) };
}
