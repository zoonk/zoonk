import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type HeardPick } from "@zoonk/ai/tasks/schools/heard-lesson-schema";
import {
  type LessonPictureRequest,
  type WrittenHeardQuestion,
  findHeardQuestionProblems,
  toHeardPick,
} from "@zoonk/ai/tasks/schools/heard-questions-schema";
import { writeHeardQuestions } from "@zoonk/ai/tasks/schools/write-heard-questions";
import { db, foundRow, tables } from "@zoonk/db";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { findClipUrls, listUnvoicedTexts } from "../../audio/shared-speech-clips";
import { LIBRARY_OWNER } from "../_utils/content-organization";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { type ContentAnalytics } from "../generation/content-analytics";
import { toCounted } from "../icons/icon-pictures";
import { type CheckQuestion, questionItemData } from "../lessons/_utils/screen-question-item";
import { listHeardLines } from "../lessons/heard/heard-lines";
import { type LibraryImageRequest } from "../media/_utils/draw-library-image";
import { getLessonPictureScope } from "../media/lesson-images";
import { isPickedByPictures } from "../media/picture-choices";
import { checkItemKeys } from "./check-item-keys";
import { listToDraw, toDrawingKey } from "./heard-drawings";
import {
  type DrawnPicture,
  HEARD_STAGE,
  listLessonPictures,
  readHeardLesson,
} from "./heard-lesson";
import { listQuestionLines } from "./heard-lines";
import { type HeardPicture, parseItemContent } from "./item-content";

/** What each of the bank's questions on a skill says, with its answers. */
async function listAsked(skillId: string): Promise<string[]> {
  const rows = await db.query.items.findMany({
    columns: { content: true, format: true },
    orderBy: { id: "asc" },
    where: { retiredAt: { isNull: true }, skillId, stage: HEARD_STAGE },
  });

  return rows.flatMap((row) => {
    const { content, format } = parseItemContent(row);

    return format === "multipleChoice"
      ? [`${content.question} (${content.options.map(({ text }) => text).join(", ")})`]
      : [];
  });
}

export type HeardDrafts = {
  language: string;
  lessonId: string;
  provenance: LibraryProvenance;
  questions: CheckQuestion[];
};

type ToWrite = { analytics: ContentAnalytics; count: number; lessonId: string; skillId: string };

function toPicture(
  { alt, counted, prompt }: LessonPictureRequest,
  drawn: readonly DrawnPicture[],
): HeardPicture {
  const asked = counted && toCounted(counted);

  // What the lesson drew is the same picture, whether it was named or asked for again in the same words.
  const same = drawn.find(
    (one) => one.prompt === prompt && isDeepStrictEqual(one.counted ?? null, asked ?? null),
  );

  return { alt, assetId: same?.assetId ?? null, ...(asked && { counted: asked }), prompt };
}

function toQuestion({
  difficulty,
  drawn,
  pick: { options, picture, says, words },
}: {
  difficulty: WrittenHeardQuestion["difficulty"];
  drawn: readonly DrawnPicture[];
  pick: HeardPick;
}): CheckQuestion {
  return {
    context: null,
    difficulty,
    fixedOrder: false,
    format: "multipleChoice",
    heard: { picture: picture && toPicture(picture, drawn), words: words?.trim() || null },
    image: null,
    options: options.map(({ feedback, isRight, picture: answer, says: name }) => ({
      isCorrect: isRight,
      // What a child who picks it is told, which is all a teacher reads of it too.
      misconception: isRight ? null : feedback.trim(),
      picture: toPicture(answer, drawn),
      reason: feedback.trim(),
      text: name.trim(),
    })),
    question: says.trim(),
    visual: null,
  };
}

/** Internal workflow bridge: one model call, and only what code finds nothing wrong with. */
export async function draftHeardQuestions({
  analytics,
  count,
  lessonId,
  skillId,
}: ToWrite): Promise<HeardDrafts> {
  const [lesson, skill, asked] = await Promise.all([
    readHeardLesson(lessonId),
    db.query.skills
      .findFirst({
        columns: { country: true, description: true, language: true, name: true },
        where: { id: skillId, visibility: "public" },
      })
      .then(foundRow),
    listAsked(skillId),
  ]);

  const pictures = listLessonPictures(lesson);

  const { data, provenance } = await writeHeardQuestions({
    analytics: { ...analytics, contentScope: "shared" },
    asked,
    count,
    country: skill.country,
    language: skill.language,
    lesson: {
      // Its question or its line comes first on a screen, and names and reasons after it.
      lines: lesson.steps.flatMap(({ content }) => listHeardLines(content).slice(0, 1)),
      title: lesson.title,
    },
    pictures,
    skill,
  });

  const { generatedAt, model, promptVersion, runId } = provenance;

  return {
    language: skill.language,
    lessonId,
    provenance: { generatedAt, model, promptVersion, runId },
    questions: data.questions.flatMap((question) => {
      const pick = toHeardPick({ pictures, question });

      return pick && findHeardQuestionProblems({ pictures, question }).length === 0
        ? [toQuestion({ difficulty: question.difficulty, drawn: pictures, pick })]
        : [];
    }),
  };
}

/** Internal workflow bridge: one model call, which answers them by what each picture is called. */
export async function checkHeardQuestions({
  analytics,
  drafts: { language, questions },
}: {
  analytics: ContentAnalytics;
  drafts: HeardDrafts;
}): Promise<CheckQuestion[]> {
  const { kept } = await checkItemKeys({
    analytics: { ...analytics, contentScope: "shared" },
    items: questions.map(({ heard: _heard, options, ...question }) => ({
      ...question,
      options: options.map(({ picture: _picture, ...option }) => option),
      visual: null,
    })),
    language,
  });

  return kept.flatMap(({ index }) => questions[index] ?? []);
}

/** A picture still to draw, and what its scene is planned from. */
export type HeardDrawing = { key: string; request: LibraryImageRequest };

/** Internal workflow bridge: every picture these questions still need, each once, drawn like their lesson's. */
export async function planHeardDrawings({
  analytics,
  lessonId,
  questions,
}: {
  analytics: LibraryImageRequest["analytics"];
  lessonId: string;
  questions: readonly CheckQuestion[];
}): Promise<{ drawings: HeardDrawing[]; looks: string[] }> {
  const toDraw = questions.flatMap((question) => listToDraw(question));

  if (toDraw.length === 0) {
    return { drawings: [], looks: [] };
  }

  const scope = getLessonPictureScope(await readHeardLesson(lessonId));

  const drawings = toDraw.map(({ canvas, picture }) => ({
    key: toDrawingKey(picture, canvas),
    request: {
      ...scope,
      alt: picture.alt,
      analytics,
      canvas,
      counted: picture.counted,
      request: picture.prompt,
      screenText: "",
      textAllowed: false,
    },
  }));

  return {
    drawings: [...new Map(drawings.map((drawing) => [drawing.key, drawing])).values()],
    looks: toDraw.flatMap(({ picture }) => picture.counted?.look ?? []),
  };
}

/**
 * Internal workflow bridge: one model call at most. Whether its pictures alone tell the right answer, asked only of
 * a question with one nobody looked at yet: the lesson's were, and what code repeats is always what it says.
 */
export async function isHeardQuestionClear({
  analytics,
  drawnIds,
  question: { heard, options, question },
}: {
  analytics: LibraryImageRequest["analytics"];
  /** Those drawn for these questions. */
  drawnIds: readonly string[];
  question: CheckQuestion;
}): Promise<boolean> {
  const isNew = options.some(
    ({ picture }) => picture && !picture.counted && drawnIds.includes(picture.assetId ?? ""),
  );

  const scene = heard?.picture?.assetId;

  // One whose check couldn't end, or rejected it, is shown to nobody: the scene as much as an answer.
  const assets = await db.query.mediaAssets.findMany({
    columns: { id: true, url: true },
    where: {
      checkOwedAt: { isNull: true },
      id: {
        in: [
          ...(scene ? [scene] : []),
          ...options.flatMap(({ picture }) => picture?.assetId ?? []),
        ],
      },
      kind: "image",
    },
  });

  const hasScene = !heard?.picture || assets.some(({ id }) => id === scene);

  const pictures = seededShuffle(options, question).flatMap(({ isCorrect, picture }) => {
    const asset = assets.find(({ id }) => id === picture?.assetId);
    return asset ? [{ isRight: isCorrect, url: asset.url }] : [];
  });

  return (
    hasScene &&
    pictures.length === options.length &&
    (!isNew || (await isPickedByPictures({ analytics, pictures, question })))
  );
}

/** Internal workflow bridge: each line no clip says yet, once. */
export function listSilentLines({
  language,
  questions,
}: {
  language: string;
  questions: readonly CheckQuestion[];
}): Promise<string[]> {
  return listUnvoicedTexts({
    language,
    texts: questions.flatMap((question) => listQuestionLines({ language, question })),
  });
}

/**
 * Internal workflow bridge: puts in everyone's bank those with a clip for every line, and says how many went in.
 * Saving twice saves once.
 */
export async function storeHeardQuestions({
  language,
  provenance,
  questions,
  skillId,
}: Pick<HeardDrafts, "language" | "provenance" | "questions"> & {
  skillId: string;
}): Promise<number> {
  const clips = await findClipUrls({
    language,
    texts: questions.flatMap((question) => listQuestionLines({ language, question })),
  });

  const voiced = questions.filter((question) =>
    listQuestionLines({ language, question }).every((line) => clips.has(line)),
  );

  return db.transaction(async (tx) => {
    const saved = await tx.query.items.findMany({
      columns: { id: true },
      where: { runId: provenance.runId, skillId },
    });

    if (saved.length > 0 || voiced.length === 0) {
      return saved.length;
    }

    await tx
      .insert(tables.items)
      .values(
        voiced.map((question) => ({
          ...questionItemData({
            contentOwner: LIBRARY_OWNER,
            language,
            question,
            skillId,
            stage: HEARD_STAGE,
          }),
          ...toProvenanceData(provenance),
        })),
      );

    return voiced.length;
  });
}
