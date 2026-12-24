import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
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

const READING_POLL = "5s";
/** A little longer than a document is waited for, so only a bug reaches it. */
const MAX_READING_POLLS = 150;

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
  const { batches, isWhole, unchanged } = await listPointBatchesStep(course);
  const found = await Promise.all(batches.map((batch) => readPointBatchStep({ ...run, batch })));

  await savePointsStep({ course, found: found.flat(), isWhole, unchanged });
}

export async function askAboutPoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  await askQuestionsStep({ analytics, course, workflowRunId });
}

export async function placeCoursePoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();

  try {
    const lots = await listPointsToPlaceStep(course);

    await Promise.all(
      lots.map((points) => placePointsStep({ analytics, course, points, workflowRunId })),
    );
  } finally {
    await endCheckStep(course);
  }
}
