import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { inWaves } from "@zoonk/utils/waves";
import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import {
  askQuestionsStep,
  countUnreadPicksStep,
  endCheckStep,
  linkPickedDocumentsStep,
  listPointBatchesStep,
  listPointsToPlaceStep,
  placePointsStep,
  readPointBatchStep,
  savePointsStep,
} from "./steps/point-steps";
import { findOwedLookStep } from "./steps/writing-steps";

const READING_POLL = "5s";
/** A little longer than a document is waited for, so only a bug reaches it. */
const MAX_READING_POLLS = 150;
/** About a hundred pages at once. Ten long manuals are ten times that. */
const BATCHES_AT_ONCE = 40;

type PointsInput = { analytics?: ContentAnalytics; course: PointCourse };

export async function readCoursePoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  const run = { analytics, course, workflowRunId };

  await repeatUntil({
    done: (unread) => unread === 0,
    run: () => countUnreadPicksStep(course),
    times: MAX_READING_POLLS,
    wait: () => sleep(READING_POLL),
  });

  await linkPickedDocumentsStep(run);
  const { batches, ...listed } = await listPointBatchesStep(course);

  const found = await inWaves(batches, BATCHES_AT_ONCE, (batch) =>
    readPointBatchStep({ ...run, batch }),
  );

  await savePointsStep({ ...listed, course, found: found.flat() });
}

export async function askAboutPoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  await askQuestionsStep({ analytics, course, workflowRunId });
}

async function placeCoursePoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  const { lots, startedAt } = await listPointsToPlaceStep(course);

  try {
    await Promise.all(
      lots.map((points) => placePointsStep({ analytics, course, points, workflowRunId })),
    );
  } catch (error) {
    // No model can judge it, so somebody settles by hand what wasn't looked for.
    if (isUnusableOutput(error)) {
      await endCheckStep({ ...course, startedAt });
    }

    throw error;
  }

  await endCheckStep({ ...course, startedAt });
}

/** What every ask on a course ends with. What fails here is still owed. */
export async function lookAtCourse({
  analytics,
  by,
  course,
}: PointsInput & { by: string }): Promise<void> {
  const { check, reading } = await findOwedLookStep({ ...course, by });

  if (reading) {
    await readCoursePoints({ analytics, course });
  }

  if (check || reading) {
    await placeCoursePoints({ analytics, course });
  }
}
