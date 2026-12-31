import "server-only";
import { endingOfLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { db, eq, tables } from "@zoonk/db";
import { type z } from "zod";
import { drawingPartsSchema } from "../content-fixes/handlers/lesson-screens/schema";
import { drawingBookSchema } from "../library/drawings/drawing-contract";
import { drawingOfScreens } from "../library/drawings/drawing-of-screens";
import { type RemadeProblems, remakeDrawnLesson } from "../library/drawings/remake-drawn-lesson";
import { readSavedLessonMap } from "../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { drawnLessonCheckSchema, drawnLessonParamsSchema } from "./drawn-lesson-contract";
import { staffRead } from "./read";

type Params = z.infer<typeof drawnLessonParamsSchema>;

/** A lesson's pictures as an agent sees them: each PNG as base64, by the name of its file. */
type Seen = { pictures: { name: string; png: string }[]; problems: RemadeProblems };

type DrawnLessonFiles = Seen & {
  language: string;
  lessonId: string;
  parts: z.infer<typeof drawingPartsSchema> | null;
  program: string;
  title: string;
  version: number;
  words: unknown;
};

async function findDrawnLesson(lessonId: string) {
  const lesson = await db.query.lessons.findFirst({
    columns: { id: true, language: true, summary: true, title: true },
    where: { id: lessonId },
    with: {
      steps: {
        columns: { content: true, kind: true, version: true },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
    },
  });

  const id = lesson && drawingOfScreens(lesson.steps);
  const drawing = id ? await db.query.lessonDrawings.findFirst({ where: { id } }) : null;
  const version = lesson?.steps[0]?.version;

  return lesson && drawing && version ? { drawing, lesson, version } : null;
}

function notDrawn(lessonId: string) {
  return {
    message: `No lesson written on a drawing with id ${lessonId}.`,
    rows: 0,
    status: "notFound" as const,
  };
}

async function see(
  input: Omit<Parameters<typeof remakeDrawnLesson>[0], "ending">,
  { words }: { words: unknown },
): Promise<Seen> {
  const { pictures, problems } = await remakeDrawnLesson({
    ...input,
    // How a lesson ends is its brief's choice, so a fix never changes it.
    ending: endingOfLesson(drawnLessonSchema.parse(words)),
  });

  return {
    pictures: pictures.map(({ name, png }) => ({ name, png: png.toString("base64") })),
    problems,
  };
}

/** Everything a fix of a drawn lesson starts from, and how the lesson looks now. */
export function getStaffDrawnLesson(input: unknown) {
  return staffRead<DrawnLessonFiles, Params>({
    call: { model: "Lesson", verb: "drawnLesson" },
    input,
    run: async ({ lessonId }) => {
      const found = await findDrawnLesson(lessonId);

      if (!found) {
        return notDrawn(lessonId);
      }

      const { drawing, lesson, version } = found;
      const { program, words } = drawing;
      const { language, title } = lesson;
      const parts = drawingPartsSchema.nullable().parse(drawing.parts);
      // What learners have, which the code that packs a drawing may have moved on from.
      const shows = {
        book: drawingBookSchema.parse(drawing.book),
        screens: lesson.steps,
        summary: readSavedLessonMap(lesson.summary),
      };

      const seen = await see({ language, parts, program, shows, words }, drawing);

      return {
        data: { ...seen, language, lessonId, parts, program, title, version, words },
        rows: 1,
      };
    },
    schema: drawnLessonParamsSchema,
  });
}

/** Tries an edited drawing and its words past a new lesson's checks. Nothing is stored. */
export function checkStaffDrawnLesson(input: unknown) {
  return staffRead<Seen, z.infer<typeof drawnLessonCheckSchema>>({
    call: { model: "Lesson", verb: "checkDrawnLesson" },
    input,
    proposes: true,
    run: async ({ lessonId, ...edited }) => {
      const found = await findDrawnLesson(lessonId);

      if (!found) {
        return notDrawn(lessonId);
      }

      const { language } = found.lesson;
      return { data: await see({ ...edited, language, shows: "made" }, found.drawing), rows: 1 };
    },
    schema: drawnLessonCheckSchema,
  });
}

/** Someone read the lesson and it's good as it is, so it isn't listed again until it's rewritten. */
export function markDrawnLessonGood(input: unknown) {
  return staffRead<{ lessonId: string; lookedAt: string }, Params>({
    call: { model: "Lesson", verb: "drawnLessonGood" },
    input,
    proposes: true,
    run: async ({ lessonId }) => {
      const found = await findDrawnLesson(lessonId);

      if (!found) {
        return notDrawn(lessonId);
      }

      const lookedAt = new Date();

      await db
        .update(tables.lessonDrawings)
        .set({ lookedAt })
        .where(eq(tables.lessonDrawings.id, found.drawing.id));

      return { data: { lessonId, lookedAt: lookedAt.toISOString() }, rows: 1 };
    },
    schema: drawnLessonParamsSchema,
  });
}
