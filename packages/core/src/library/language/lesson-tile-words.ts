import "server-only";
import { db, foundRow } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import {
  listVoicedBankWords,
  normalizeWordKey,
} from "../../player/contracts/build-word-bank-options";
import { listReadTiles } from "./_utils/line-readings";
import { findManyReadWords } from "./_utils/many-read-words";
import { saveBankWords } from "./_utils/shared-vocabulary";
import { type SilentRow, listLessonSilentAudio } from "./silent-audio";

async function readLesson(lessonId: string) {
  return db.query.lessons
    .findFirst({
      columns: {
        generatedAt: true,
        model: true,
        promptVersion: true,
        runId: true,
        targetLanguage: true,
      },
      where: { id: lessonId },
      with: {
        sentences: {
          columns: { distractors: true, sentenceId: true },
          with: { sentence: { columns: { romanization: true, sentence: true } } },
        },
        steps: { columns: { content: true, kind: true, sentenceId: true } },
        words: { columns: {}, with: { word: { columns: { word: true } } } },
      },
    })
    .then((row) => row ?? null);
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

  const organization = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  const toKey = (word: string) => normalizeWordKey({ language: targetLanguage, word });
  const lessonWordKeys = new Set(lesson.words.map((link) => toKey(link.word.word)));

  const sentences = new Map(
    lesson.sentences.map((link) => [
      link.sentenceId,
      { distractors: link.distractors, sentence: link.sentence.sentence },
    ]),
  );

  const bankWordIds = await saveBankWords({
    organizationId: organization.id,
    provenance: lesson,
    readTiles: listReadTiles({
      language: targetLanguage,
      lines: lesson.sentences.map(({ sentence: { romanization, sentence } }) => ({
        line: sentence,
        romanization,
      })),
      manyRead: await findManyReadWords({ targetLanguage }),
    }),
    targetLanguage,
    texts: listVoicedBankWords({ sentences, steps: lesson.steps }).filter(
      (word) => !lessonWordKeys.has(toKey(word)),
    ),
  });

  return listLessonSilentAudio({ sentenceIds: [], targetLanguage, wordIds: bankWordIds });
}
