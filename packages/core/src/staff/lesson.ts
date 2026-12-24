import "server-only";
import { asc } from "@zoonk/db";
import { type z } from "zod";
import { parseStoredLessonSpec } from "../library/lessons/_utils/stored-lesson-spec";
import { readSavedLessonMap } from "../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { readSavedStepMarks } from "../library/marks/step-marks";
import { staffLessonParamsSchema, type staffLessonSchema } from "./lesson-contract";
import { staffRead, staffTransaction } from "./read";

async function readLesson(lessonId: string) {
  const lesson = await staffTransaction(
    (db) =>
      db.query.lessons
        .findFirst({
          columns: {
            id: true,
            language: true,
            spec: true,
            summary: true,
            targetLanguage: true,
            title: true,
          },
          where: { id: lessonId },
          with: {
            sentences: {
              columns: {
                distractors: true,
                explanation: true,
                otherSentenceOrders: true,
                otherTranslationOrders: true,
                position: true,
                translation: true,
                translationDistractors: true,
              },
              orderBy: (row) => [asc(row.position), asc(row.sentenceId)],
              with: {
                sentence: {
                  columns: { audioUrl: true, id: true, romanization: true, sentence: true },
                },
              },
            },
            steps: {
              columns: {
                content: true,
                id: true,
                kind: true,
                marks: true,
                mediaAssetId: true,
                position: true,
                sentenceId: true,
                skillId: true,
                sourceId: true,
                sourcePage: true,
                version: true,
                wordId: true,
              },
              orderBy: { position: "asc" },
              where: CURRENT_STEPS,
              with: {
                sentence: { columns: { sentence: true } },
                word: { columns: { word: true } },
              },
            },
            words: {
              columns: { distractors: true, note: true, position: true, translation: true },
              orderBy: (row) => [asc(row.position), asc(row.wordId)],
              with: {
                word: { columns: { audioUrl: true, id: true, romanization: true, word: true } },
              },
            },
          },
        })
        .then((row) => row ?? null),
    { isolationLevel: "repeatable read" },
  );

  if (!lesson) {
    return { message: `No Lesson with id ${lessonId}.`, rows: 0, status: "notFound" as const };
  }

  const { id, language, sentences, spec, steps, summary, targetLanguage, title, words } = lesson;
  const ideas = readSavedLessonMap(summary)?.ideas ?? [];

  const data = {
    id,
    ideas: ideas.map(({ label, text }) => ({ label, text })),
    language,
    plan: parseStoredLessonSpec(spec),
    screens: steps.map(
      ({ marks, sentence, sourceId, sourcePage, version: _version, word, ...step }) => ({
        ...step,
        citation: sourceId ? { page: sourcePage, sourceId } : null,
        ideaIndex: readSavedStepMarks(marks)?.ideaIndex ?? null,
        sentence: sentence?.sentence ?? null,
        word: word?.word ?? null,
      }),
    ),
    sentences: sentences.map(({ sentence: { audioUrl, ...sentence }, ...row }) => ({
      ...row,
      ...sentence,
      audioAvailable: Boolean(audioUrl),
    })),
    targetLanguage,
    title,
    version: steps[0]?.version ?? null,
    words: words.map(({ word: { audioUrl, ...word }, ...row }) => ({
      ...row,
      ...word,
      audioAvailable: Boolean(audioUrl),
    })),
  } satisfies z.infer<typeof staffLessonSchema>;

  return { data, rows: 1 + steps.length + words.length + sentences.length };
}

export function getStaffLesson(input: unknown) {
  return staffRead<z.infer<typeof staffLessonSchema>, z.infer<typeof staffLessonParamsSchema>>({
    call: { model: "Lesson", verb: "lesson" },
    input,
    run: ({ lessonId }) => readLesson(lessonId),
    schema: staffLessonParamsSchema,
  });
}
