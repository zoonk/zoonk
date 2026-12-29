import { type ToolWords } from "@zoonk/core/library/tool-lessons/make-tool-lesson";
import { repeatUntil } from "../_shared/repeat-until";
import { drawMissingIcons } from "../marks/find-or-draw-icons";
import { proveTaught } from "./prove-taught";
import { type BriefedRun } from "./steps/briefed-lesson-steps";
import { holdBackUntaughtStep } from "./steps/taught-parts-steps";
import {
  dropBrokenScreensStep,
  listToolPicturesStep,
  readToolWordsStep,
  repairToolWordsStep,
  saveToolLessonStep,
  writeToolWordsStep,
} from "./steps/tool-lesson-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";

const MAX_REPAIRS = 2;

type Making = { input: WriteInput; run: BriefedRun };

function needsRepair({ problems: { broken, weak } }: ToolWords): boolean {
  return broken.length + weak.length > 0;
}

/** Null when it still can't be played after its repairs. */
async function writeOn(
  { input: { lessonId }, run: { writing } }: Making,
  tool: string | null,
): Promise<ToolWords | null> {
  const written = await writeToolWordsStep({ lessonId, run: writing, tool });

  const words = needsRepair(written)
    ? await repeatUntil<ToolWords>({
        done: (repaired) => !needsRepair(repaired),
        run: (previous = written) => repairToolWordsStep({ run: writing, words: previous }),
        times: MAX_REPAIRS,
      })
    : written;

  return words.problems.broken.length === 0
    ? words
    : dropBrokenScreensStep({ run: writing, words });
}

/**
 * Writes the lesson on the tool its brief picked. When that doesn't come out whole, and when no tool
 * fits, pictures and questions teach the same brief, so a learner never waits for nothing.
 */
export async function writeToolLesson(making: Making): Promise<LessonWriteOutcome> {
  const { input, run } = making;
  const { tool } = run.writing.brief.practice;
  const words = (tool !== null && (await writeOn(making, tool))) || (await writeOn(making, null));

  if (!words) {
    throw new Error("The lesson's words didn't come out whole");
  }

  const {
    untaught,
    verdicts,
    words: read,
  } = await proveTaught({
    repair: (asked) => repairToolWordsStep({ run: run.writing, words: asked }),
    run: run.writing,
    words: await readToolWordsStep({ run: run.writing, words }),
  });

  if (untaught.length > 0) {
    return holdBackUntaughtStep({ input, model: read.provenance.model, untaught });
  }

  const { lesson } = read;

  if (!lesson) {
    throw new Error("The lesson that was read has no words");
  }

  await drawMissingIcons({
    analytics: run.writing.analytics,
    needs: await listToolPicturesStep(lesson),
    readers: run.readers,
    runId: input.workflowRunId,
  });

  return saveToolLessonStep({ imageScope: run.imageScope, input, lesson, verdicts, words: read });
}
