import { listOf, related } from "@zoonk/db";
import "server-only";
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
      db.orm.public.Lesson.where({ id: lessonId })
        .select("id", "language", "spec", "summary", "targetLanguage", "title")
        .include("sentences", (sentencesRows) =>
          sentencesRows
            .orderBy([
              (sentencesRow) => sentencesRow.position.asc(),
              (sentencesRow) => sentencesRow.sentenceId.asc(),
            ])
            .select(
              "distractors",
              "explanation",
              "otherSentenceOrders",
              "otherTranslationOrders",
              "position",
              "translation",
              "translationDistractors",
            )
            .include("sentence", (sentenceRows) =>
              sentenceRows.select("audioUrl", "id", "romanization", "sentence"),
            ),
        )
        .include("steps", (stepsRows) =>
          stepsRows
            .where(CURRENT_STEPS)
            .orderBy((stepsRow) => stepsRow.position.asc())
            .select(
              "content",
              "id",
              "kind",
              "marks",
              "mediaAssetId",
              "position",
              "sentenceId",
              "skillId",
              "sourceId",
              "sourcePage",
              "version",
              "wordId",
            )
            .include("sentence", (sentenceRows) => sentenceRows.select("sentence"))
            .include("word", (wordRows) => wordRows.select("word")),
        )
        .include("words", (wordsRows) =>
          wordsRows
            .orderBy([(wordsRow) => wordsRow.position.asc(), (wordsRow) => wordsRow.wordId.asc()])
            .select("distractors", "note", "position", "translation")
            .include("word", (wordRows) =>
              wordRows.select("audioUrl", "id", "romanization", "word"),
            ),
        )
        .first(),
    { isolationLevel: "RepeatableRead" },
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
    sentences: sentences.map(({ sentence: saved, ...row }) => {
      const { audioUrl, ...sentence } = related(saved);

      return {
        ...row,
        ...sentence,
        audioAvailable: Boolean(audioUrl),
        distractors: listOf(row.distractors),
        otherSentenceOrders: listOf(row.otherSentenceOrders),
        otherTranslationOrders: listOf(row.otherTranslationOrders),
        translationDistractors: listOf(row.translationDistractors),
      };
    }),
    targetLanguage,
    title,
    version: steps[0]?.version ?? null,
    words: words.map(({ word: saved, ...row }) => {
      const { audioUrl, ...word } = related(saved);

      return {
        ...row,
        ...word,
        audioAvailable: Boolean(audioUrl),
        distractors: listOf(row.distractors),
      };
    }),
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
