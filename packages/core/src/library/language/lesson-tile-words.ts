import "server-only";
import { listOf, prisma, related } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import {
  listVoicedBankWords,
  normalizeWordKey,
} from "../../player/contracts/build-word-bank-options";
import { saveBankWords } from "./_utils/shared-vocabulary";
import { type SilentRow, listLessonSilentAudio } from "./silent-audio";

async function readLesson(lessonId: string) {
  return prisma.orm.public.Lesson.where({ id: lessonId })
    .select("generatedAt", "model", "promptVersion", "runId", "targetLanguage")
    .include("sentences", (links) =>
      links
        .select("distractors", "sentenceId")
        .include("sentence", (sentence) => sentence.select("sentence")),
    )
    .include("steps", (steps) => steps.select("content", "kind", "sentenceId"))
    .include("words", (links) =>
      links.select("wordId").include("word", (word) => word.select("word")),
    )
    .first();
}

/**
 * Internal workflow bridge. A lesson's reading tiles get their words when it's written, so a tile
 * its sentences now split differently, after a fix or a change to how Japanese splits, has none
 * yet. This saves the missing ones and returns the lesson's tile words still to voice.
 */
export async function saveLessonTileWords({
  lessonId,
}: {
  lessonId: string;
}): Promise<SilentRow[]> {
  const lesson = await readLesson(lessonId);
  const targetLanguage = lesson?.targetLanguage;

  if (!lesson || !targetLanguage || !isTTSSupportedLanguage(targetLanguage)) {
    return [];
  }

  const organization = await prisma.orm.public.Organization.where({
    slug: AI_ORG_SLUG,
  }).firstOrThrow();

  const toKey = (word: string) => normalizeWordKey({ language: targetLanguage, word });
  const lessonWordKeys = new Set(lesson.words.map((link) => toKey(related(link.word).word)));

  const sentences = new Map(
    lesson.sentences.map((link) => [
      link.sentenceId,
      { distractors: listOf(link.distractors), sentence: related(link.sentence).sentence },
    ]),
  );

  const bankWordIds = await saveBankWords({
    organizationId: organization.id,
    provenance: lesson,
    targetLanguage,
    texts: listVoicedBankWords({ sentences, steps: lesson.steps }).filter(
      (word) => !lessonWordKeys.has(toKey(word)),
    ),
  });

  return listLessonSilentAudio({
    sentenceIds: [],
    targetLanguage,
    wordIds: [...new Set(bankWordIds.values())],
  });
}
