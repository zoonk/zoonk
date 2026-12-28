import {
  type DrawnLesson,
  drawnLessonSchema,
} from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type Lesson, db, eq, foundRow, tables } from "@zoonk/db";
import { type LessonAttrs, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { remakeDrawnLesson } from "../remake-drawn-lesson";
import { saveDrawing } from "../save-drawing";

const SMALL = 5;

/** A ball that's dragged to the left or the right, `radius` big. */
export function ballProgram(radius = SMALL): string {
  return `tool({
    act: { label: "Drop", film: () => [{ ms: 100 }] },
    cases: [{ at: 0 }, { at: 1 }],
    draw: ({ at }) => <svg><circle id="ball" cx={50 + at * 40} r={${String(radius)}} /></svg>,
    moves: () => [{ id: "ball", stops: [0, 1].map((at) => ({ says: "stop " + at, to: { at } })) }],
    result: ({ at }) => ({ side: at === 0 ? "left" : "right" }),
    start: { at: 0 },
    tries: [{ at: 0 }],
  });`;
}

const LEFT = { at: 0 };
const RIGHT = { at: 1 };

function ballWords(icon: string): DrawnLesson {
  const seen = { after: "It fell.", press: "Drop", text: "Watch the ball.", title: "A side" };
  const idea = { about: "Where it falls", icon, text: "It falls straight down." };
  const shown = { icon, text: "A ball" };

  return drawnLessonSchema.parse({
    cases: [
      { ...seen, id: "left", name: "Left", state: LEFT },
      { ...seen, id: "right", name: "Right", state: RIGHT },
    ],
    ideas: ["Use", "Sides", "You"].map((label) => ({ ...idea, label })),
    map: {
      names: [
        { case: "left", word: "Left" },
        { case: "right", word: "Right" },
      ],
      what: "Which side it falls on.",
    },
    opening: {
      picture: [
        { icon, label: "Ball" },
        { icon, label: "Floor" },
      ],
      text: "A **fall** has a side.",
    },
    practice: [
      {
        ask: "Drop it on the right",
        misses: [{ line: "That's the left.", when: { side: "left" }, word: "Left" }],
        start: LEFT,
        works: { line: "It fell on the right.", when: { side: "right" }, word: "Right" },
      },
    ],
    question: {
      explanation: "It falls where it was.",
      places: [
        { case: "left", text: "Left" },
        { case: "right", text: "Right" },
      ],
      put: [
        { ask: "Where does it fall?", at: 1, shows: shown, why: "It was on the right." },
        { ask: "And this one?", at: 0, shows: { ...shown, text: "A cup" }, why: "It was left." },
        { ask: "And now?", at: 1, shows: { ...shown, text: "A key" }, why: "It was right." },
      ],
    },
    title: "Falling",
    uses: {
      rows: [
        { does: "Lands where it's dropped", icon, name: "Ball" },
        { does: "Lands there too", icon, name: "Key" },
      ],
      text: "Everything falls.",
      title: "What falls",
    },
  });
}

/** Writes a lesson on `ballProgram`, saved as the pipeline saves one. Mock `withStage` with `fakeStage`. */
export async function drawLessonFixture(lesson: Lesson) {
  // Without a file yet, so nothing is downloaded.
  const icon = await lessonIconFixture({ smallUrl: null, url: null });
  const program = ballProgram();
  const words = ballWords(icon.name);

  const { made, problems } = await remakeDrawnLesson({
    ending: "endings",
    language: lesson.language,
    parts: null,
    program,
    words,
  });

  if (!made) {
    throw new Error(`The test's lesson is broken: ${problems.broken.join("; ")}`);
  }

  const provenance = {
    generatedAt: new Date(),
    model: "test",
    promptVersion: "test",
    runId: "test",
  };

  await saveDrawing(db, { drawing: { ...made.drawing, provenance }, lessonId: lesson.id });

  await db.delete(tables.steps).where(eq(tables.steps.lessonId, lesson.id));

  const steps = await Promise.all(
    made.screens.map(({ content, ideaIndex, kind }, position) =>
      libraryStepFixture({
        content,
        kind,
        lessonId: lesson.id,
        marks:
          ideaIndex === null
            ? undefined
            : { example: null, iconId: null, iconPending: false, ideaIndex, underline: null },
        position,
      }),
    ),
  );

  foundRow(
    await db
      .update(tables.lessons)
      .set({ summary: made.summary })
      .where(eq(tables.lessons.id, lesson.id))
      .returning({ id: tables.lessons.id }),
  );

  return { drawingId: made.drawing.id, lesson, program, steps, words };
}

export async function drawnLessonFixture(attrs: LessonAttrs = {}) {
  return drawLessonFixture(await libraryLessonFixture({ contentStatus: "completed", ...attrs }));
}
