import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import {
  type EditedDrawing,
  type MadeDrawing,
  type NamedDraft,
} from "@zoonk/core/library/drawings/make-drawing";
import { type WrittenWords } from "@zoonk/core/library/drawings/make-drawn-lesson";
import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { drawMissingIcons } from "../marks/find-or-draw-icons";
import {
  type DrawnRun,
  cropLessonStep,
  draftDrawingStep,
  editDrawingsStep,
  inspectDrawingStep,
  isGoodEditStep,
  listLessonPicturesStep,
  lookAtDrawingStep,
  readLessonStep,
  redraftDrawingStep,
  repairEditedDrawingStep,
  repairWordsStep,
  saveDrawnLessonStep,
  writeWordsStep,
} from "./steps/drawn-lesson-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";

/** One alone lost to the drawings of a chain that cost twice as much, and three tied with them. */
const DRAWINGS = 3;
/** The first call puts the long prompt in the provider's cache, and the others read it from there. */
const CACHE_WAIT_SECONDS = 3;
const MAX_REPAIRS = 2;

type Making = {
  /** Names this run has already asked for, so the three drawings never pay for one twice. */
  asked: Map<string, Promise<void>>;
  input: WriteInput;
  run: DrawnRun;
};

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

/** Sent back only when it doesn't work: what a ruler finds is for the editor, in the one it picks. */
async function drawOne(making: Making, order: number): Promise<MadeDrawing | null> {
  if (order > 0) {
    await sleep(`${order * CACHE_WAIT_SECONDS}s`);
  }

  const draft = await draftDrawingStep(making.run.writing);

  if (!draft) {
    return null;
  }

  const first = await inspect(making, draft);

  const drawn = isWhole(first)
    ? first
    : await repeatUntil<MadeDrawing>({
        done: isWhole,
        run: async (previous = first) =>
          inspect(making, await redraftDrawingStep({ draft: previous, run: making.run.writing })),
        times: MAX_REPAIRS,
      });

  return isWhole(drawn) ? drawn : null;
}

/** An edit goes in only when it leaves the drawing whole, after one try at solving what it broke. */
async function settleEdit(making: Making, { before, edited }: EditedDrawing): Promise<MadeDrawing> {
  if (edited.program === before.program) {
    return before;
  }

  const first = await inspect(making, edited);

  if (await isGoodEditStep({ before, edited: first })) {
    return first;
  }

  const repaired = await inspect(
    making,
    await repairEditedDrawingStep({ edited: first, run: making.run.writing }),
  );

  return (await isGoodEditStep({ before, edited: repaired })) ? repaired : before;
}

/** The learner's drawing is already good after the first look, so a second one that fails is skipped. */
async function lookOnceMore(making: Making, drawing: MadeDrawing): Promise<MadeDrawing> {
  try {
    return await settleEdit(making, await lookAtDrawingStep({ drawing, run: making.run.writing }));
  } catch (error) {
    await reportFromWorkflow("A second look at a lesson's drawing failed", { error });
    return drawing;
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
async function crop(
  { run }: Making,
  { drawing, words }: { drawing: MadeDrawing; words: WrittenWords },
) {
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

/**
 * Draws a lesson three times at once, has an editor pick and fix one, writes the words on it, and
 * has somebody who knows the subject read it last. Null when no drawing or no words came out whole,
 * so the lesson is written the way every lesson without a drawing is.
 */
export async function drawAndWriteLesson(
  lesson: Omit<Making, "asked">,
): Promise<LessonWriteOutcome | null> {
  const making: Making = { ...lesson, asked: new Map() };

  const drawn = await Promise.all(
    Array.from({ length: DRAWINGS }, async (_, order) => {
      try {
        return await drawOne(making, order);
      } catch (error) {
        await reportFromWorkflow("One of a lesson's drawings failed", { error });
        return null;
      }
    }),
  );

  const drafts = drawn.filter((drawing) => drawing !== null);

  if (drafts.length === 0) {
    return null;
  }

  const picked = await settleEdit(
    making,
    await editDrawingsStep({ drafts, run: making.run.writing }),
  );

  // The second look keeps every place of the drawing, so the words written meanwhile still fit it.
  const [drawing, words] = await Promise.all([
    lookOnceMore(making, picked),
    writeOn(making, picked),
  ]);

  if (!words.lesson || words.problems.broken.length > 0) {
    return null;
  }

  const [read, parts] = await Promise.all([
    readLessonStep({ drawing, run: making.run.writing, words }),
    crop(making, { drawing, words }),
  ]);

  const { lesson: written } = read.words;

  if (!written) {
    return null;
  }

  await drawPictures(
    making,
    await listLessonPicturesStep({ drawing: read.drawing, lesson: written }),
  );

  return saveDrawnLessonStep({
    drawing: read.drawing,
    input: making.input,
    lesson: written,
    parts,
    words: read.words,
  });
}
