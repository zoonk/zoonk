import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type MadeDrawing, type NamedDraft } from "@zoonk/core/library/drawings/make-drawing";
import { type WrittenWords } from "@zoonk/core/library/drawings/make-drawn-lesson";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { drawMissingIcons } from "../marks/find-or-draw-icons";
import { proveTaught } from "./prove-taught";
import { type BriefedRun } from "./steps/briefed-lesson-steps";
import {
  cropLessonStep,
  draftDrawingStep,
  inspectDrawingStep,
  listLessonPicturesStep,
  readLessonStep,
  redraftDrawingStep,
  repairWordsStep,
  saveDrawnLessonStep,
  startDrawingStep,
  writeWordsStep,
} from "./steps/drawn-lesson-steps";
import { holdBackUntaughtStep } from "./steps/taught-parts-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";

const MAX_REPAIRS = 2;

type Making = {
  /** Names this run has already asked for, so a drawing that changes never pays for one twice. */
  asked: Map<string, Promise<void>>;
  input: WriteInput;
  run: BriefedRun;
};

type Drawn = { drawing: MadeDrawing; words: WrittenWords };

async function drawPictures(
  { asked, input, run }: Making,
  needs: readonly IconNeed[],
): Promise<void> {
  const missing = needs.filter(({ name }) => !asked.has(name));

  if (missing.length > 0) {
    const drawing = drawMissingIcons({
      analytics: run.writing.analytics,
      needs: missing,
      readers: run.readers,
      runId: input.workflowRunId,
    });

    missing.forEach(({ name }) => asked.set(name, drawing));
  }

  await Promise.all(needs.map(({ name }) => asked.get(name) ?? Promise.resolve()));
}

/** A drawing is looked at with its pictures on it, so the ones the library lacks are drawn first. */
async function inspect(making: Making, draft: NamedDraft): Promise<MadeDrawing> {
  await drawPictures(making, draft.needs);
  return inspectDrawingStep(draft);
}

function isWhole({ problems }: MadeDrawing): boolean {
  return problems.broken.length === 0;
}

function isClean({ problems }: MadeDrawing): boolean {
  return problems.broken.length + problems.found.length === 0;
}

function pickBetter(before: MadeDrawing, after: MadeDrawing): MadeDrawing {
  const [was, is] = [before.problems, after.problems];

  const isBetter =
    is.broken.length === was.broken.length
      ? is.found.length < was.found.length
      : is.broken.length < was.broken.length;

  return isBetter ? after : before;
}

/** Sent back while it doesn't work or a ruler finds something, and only a better one is kept. */
async function drawOnce(making: Making): Promise<MadeDrawing | null> {
  const draft = await draftDrawingStep(making.run.writing);

  if (!draft) {
    return null;
  }

  const first = await inspect(making, draft);

  const drawn = isClean(first)
    ? first
    : await repeatUntil<MadeDrawing>({
        done: isClean,
        run: async (previous = first) =>
          pickBetter(
            previous,
            await inspect(
              making,
              await redraftDrawingStep({ draft: previous, run: making.run.writing }),
            ),
          ),
        times: MAX_REPAIRS,
      });

  return isWhole(drawn) ? drawn : null;
}

/** Null when its model is down too: the lesson is taught on a tool instead of failing. */
async function draw(making: Making): Promise<MadeDrawing | null> {
  try {
    return await drawOnce(making);
  } catch (error) {
    await reportFromWorkflow("A lesson's drawing failed", { error });
    return null;
  }
}

function needsRepair({ problems: { broken, weak } }: WrittenWords): boolean {
  return broken.length + weak.length > 0;
}

async function writeOn({ input, run }: Making, drawing: MadeDrawing): Promise<WrittenWords> {
  const written = await writeWordsStep({ drawing, lessonId: input.lessonId, run: run.writing });

  return needsRepair(written)
    ? repeatUntil<WrittenWords>({
        done: (words) => !needsRepair(words),
        run: (previous = written) =>
          repairWordsStep({ drawing, run: run.writing, words: previous }),
        times: MAX_REPAIRS,
      })
    : written;
}

/** Cropped by code when nobody could look, so it never holds a lesson back. */
async function crop({ run }: Making, { drawing, words }: Drawn) {
  const { lesson } = words;

  if (!lesson) {
    return null;
  }

  try {
    const first = await cropLessonStep({ drawing, lesson, run: run.writing });
    return first && (await cropLessonStep({ before: first, drawing, lesson, run: run.writing }));
  } catch (error) {
    await reportFromWorkflow("Cropping a lesson's small drawings failed", { error });
    return null;
  }
}

/** What the small drawings are cut from: when the last read changes it, they're cut again. */
function croppedFrom({ drawing, words: { lesson } }: Drawn): string {
  return JSON.stringify([
    drawing.program,
    lesson?.first.map(({ state }) => state),
    lesson?.cases.map(({ id, state }) => [id, state]),
  ]);
}

/**
 * Draws the lesson, writes the words on its drawing, and has somebody who knows the subject read it
 * last. Null when no drawing, no words or no screens came out whole, so the same brief is taught on a tool.
 */
export async function drawAndWriteLesson(
  lesson: Omit<Making, "asked">,
): Promise<LessonWriteOutcome | null> {
  const making: Making = { ...lesson, asked: new Map() };
  await startDrawingStep(lesson.input.lessonId);
  const drawing = await draw(making);

  if (!drawing) {
    return null;
  }

  const words = await writeOn(making, drawing);

  if (!words.lesson || words.problems.broken.length > 0) {
    return null;
  }

  const [read, cropped] = await Promise.all([
    readLessonStep({ drawing, run: making.run.writing, words }),
    crop(making, { drawing, words }),
  ]);

  const {
    untaught,
    verdicts,
    words: proven,
  } = await proveTaught({
    program: read.drawing.program,
    repair: (asked) =>
      repairWordsStep({ drawing: read.drawing, run: making.run.writing, words: asked }),
    run: making.run.writing,
    words: read.words,
  });

  const { lesson: written } = proven;

  if (untaught.length > 0) {
    return holdBackUntaughtStep({ input: making.input, model: proven.provenance.model, untaught });
  }

  if (!written) {
    return null;
  }

  const final = { drawing: read.drawing, words: proven };

  const crops =
    croppedFrom(final) === croppedFrom({ drawing, words }) ? cropped : await crop(making, final);

  await drawPictures(
    making,
    await listLessonPicturesStep({ drawing: read.drawing, lesson: written }),
  );

  try {
    return await saveDrawnLessonStep({
      crops,
      drawing: read.drawing,
      input: making.input,
      lesson: written,
      verdicts,
      words: proven,
    });
  } catch (error) {
    await reportFromWorkflow("A drawn lesson couldn't be saved", { error });
    return null;
  }
}
