import {
  type HeardDraft,
  type HeardLessonInput,
  type HeardReading,
} from "@zoonk/core/library/lessons/heard/heard-lesson";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { joinRun } from "../_shared/run-token";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { type ImageAnalytics } from "../images/steps/lesson-image-steps";
import {
  draftHeardLessonStep,
  holdBackHeardLessonStep,
  judgeHeardLessonStep,
  saveHeardLessonStep,
} from "./steps/heard-lesson-steps";
import { isLessonVoicedStep } from "./steps/lesson-clips-steps";
import { type LessonWriteOutcome } from "./steps/write-lesson-content-step";
import { voiceLessonLines } from "./voice-lesson-lines";

/** What two rewrites don't clear, a third rarely does. */
const MAX_FIXES = 2;

type Round = { draft: HeardDraft; fixes: number; reading: HeardReading };

const hasStop = ({ findings }: HeardReading) => findings.some(({ stops }) => stops);

/** Everything found in the first draft is worth writing again for. After it, only what would stop a child. */
const isDone = ({ fixes, reading }: Round) =>
  fixes === 0 ? reading.findings.length === 0 : !hasStop(reading);

/**
 * A lesson for children who don't read yet, planned and written in one call, then done by a reader who can't
 * read either. It isn't saved until nothing in it would stop a child.
 */
export async function writeHeardLesson(input: HeardLessonInput): Promise<LessonWriteOutcome> {
  const { draft, reading } = await repeatUntil<Round>({
    done: isDone,
    run: async (previous) => {
      const findings = previous?.reading.findings;

      const written = await draftHeardLessonStep({ ...input, findings, previous: previous?.draft });

      return {
        draft: written,
        fixes: previous ? previous.fixes + 1 : 0,
        reading: await judgeHeardLessonStep({ ...input, draft: written, earlier: findings }),
      };
    },
    times: MAX_FIXES + 1,
  });

  return hasStop(reading)
    ? holdBackHeardLessonStep({ ...input, draft, findings: reading.findings })
    : saveHeardLessonStep({ ...input, draft, verdicts: reading.verdicts });
}

/**
 * Its pictures and its voice are the lesson: there's nothing else to go by, so it opens after both. A line no
 * voice could say fails the run, since a lesson with a silent screen isn't written yet.
 */
export async function drawAndVoice({
  analytics,
  imageAnalytics,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  imageAnalytics: ImageAnalytics;
  lessonId: string;
}): Promise<void> {
  await Promise.all([
    voiceLessonLines({ analytics, lessonId }),
    start(lessonImagesWorkflow, [{ analytics: imageAnalytics, lessonId }]).then((run) =>
      joinRun(run),
    ),
  ]);

  if (!(await isLessonVoicedStep(lessonId))) {
    throw new Error("A line of a lesson for children who don't read yet has no voice");
  }
}
