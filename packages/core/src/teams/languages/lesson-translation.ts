import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { db } from "@zoonk/db";
import { drawingPartsSchema } from "../../content-fixes/handlers/lesson-screens/schema";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { drawingBookSchema } from "../../library/drawings/drawing-contract";
import { drawingOfScreens } from "../../library/drawings/drawing-of-screens";
import { saveDrawnLesson } from "../../library/drawings/save-drawn-lesson";
import { type LessonToSave } from "../../library/drawings/save-lesson-screens";
import {
  type LessonToTranslate,
  type TranslatedWords,
  translateWords,
} from "../../library/drawings/translate-words";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { parseStoredLessonSpec } from "../../library/lessons/_utils/stored-lesson-spec";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { toPrivateTo } from "../../library/private-to";
import { readHouseWords } from "../company/house-words";
import { findTwin } from "./language-pair";

type Translation = {
  /** Its plan, which the drawing's words follow: nobody plans the same lesson twice. */
  brief: NonNullable<LessonSpec["brief"]>;
  lost: string[];
  /** Whoever drew it, which stays true of its drawing in every language. */
  provenance: LibraryProvenance;
  source: LessonToTranslate;
};

function readLesson(lessonId: string) {
  return db.query.lessons.findFirst({
    where: { id: lessonId },
    with: {
      homeChapter: { columns: {}, with: { homeCourse: { columns: { id: true } } } },
      skills: { with: { skill: { columns: { name: true } } } },
    },
  });
}

type Read = NonNullable<Awaited<ReturnType<typeof readLesson>>>;

/** The drawn lesson a company's lesson says again in another language. Null for any other lesson. */
async function findTranslation(lesson: Read): Promise<Translation | null> {
  const twin = await findTwin(lesson);

  const first = twin
    ? await db.query.lessons.findFirst({
        columns: { spec: true },
        where: { id: twin.id },
        with: { steps: { columns: { content: true }, where: CURRENT_STEPS } },
      })
    : undefined;

  const drawingId = first && drawingOfScreens(first.steps);

  const drawing = drawingId
    ? await db.query.lessonDrawings.findFirst({ where: { id: drawingId } })
    : undefined;

  const brief = parseStoredLessonSpec(first?.spec)?.brief;

  return twin && drawing && brief
    ? {
        brief,
        lost: twin.lost,
        provenance: drawing,
        source: {
          book: drawingBookSchema.parse(drawing.book),
          parts: drawingPartsSchema.nullable().parse(drawing.parts),
          program: drawing.program,
          words: drawnLessonSchema.parse(drawing.words),
        },
      }
    : null;
}

/**
 * Internal workflow bridge: the plan of a lesson that says a drawn one again, with no model: the first one's facts, and
 * its own name and skills. Null for a lesson that's planned as any other.
 */
export async function planTranslation(lessonId: string): Promise<LessonSpec | null> {
  const lesson = await readLesson(lessonId);
  const translation = lesson ? await findTranslation(lesson) : null;

  if (!lesson || !translation) {
    return null;
  }

  const { canDo, description, estimatedMinutes, skills, title } = lesson;

  return {
    brief: translation.brief,
    canDo: canDo ?? title,
    description,
    estimatedMinutes,
    screens: [],
    skills: skills.map(({ skill: { name } }) => ({
      description,
      example: description,
      hard: false,
      name,
      topic: title,
      useCase: description,
    })),
    title,
  };
}

/** Internal workflow bridge: one try, from the last one when it left something. Null for any other lesson. */
export async function translateLesson({
  analytics,
  before,
  lessonId,
  wait = "later",
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  before?: TranslatedWords;
  lessonId: string;
  wait?: CallWait;
  workflowRunId: string;
}): Promise<TranslatedWords | null> {
  const lesson = await readLesson(lessonId);
  const translation = lesson ? await findTranslation(lesson) : null;

  if (!lesson || !translation) {
    return null;
  }

  return translateWords({
    before,
    context: {
      analytics: toContentAnalytics({ analytics, scope: lesson, workflowRunId }),
      libraryInput: false,
      serviceTier: chooseServiceTier({ wait }),
    },
    houseWords: await readHouseWords(toPrivateTo(lesson).teamId),
    language: lesson.language,
    lost: translation.lost,
    source: translation.source,
  });
}

/** Internal workflow bridge: null when its claim was lost, or the first lesson went away meanwhile. */
export async function saveTranslation({
  translated: { lesson: words, provenance },
  ...saved
}: LessonToSave & { translated: TranslatedWords }) {
  const lesson = await readLesson(saved.lessonId);
  const translation = lesson && words ? await findTranslation(lesson) : null;

  return translation && words
    ? saveDrawnLesson({
        ...saved,
        crops: translation.source.parts,
        drawing: { program: translation.source.program, provenance: translation.provenance },
        lesson: words,
        words: { provenance },
      })
    : null;
}
