import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import {
  askQuestionsStep,
  countUnreadPicksStep,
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

/**
 * Finds every rule in the documents picked for a course, before anything is written from them. Null documents, no
 * rules: a course from a sentence alone has nothing to leave out.
 */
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

/** What the documents leave open, asked once the rules are known. */
export async function askAboutPoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  await askQuestionsStep({ analytics, course, workflowRunId });
}

/** Reads the course backwards: which lesson teaches each rule, or that none does. */
export async function placeCoursePoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  const lots = await listPointsToPlaceStep(course);

  await Promise.all(
    lots.map((points) => placePointsStep({ analytics, course, points, workflowRunId })),
  );
}
