import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { inWaves } from "@zoonk/utils/waves";
import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow, settle } from "../_shared/workflow-report";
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
import { takeLookStep } from "./steps/writing-steps";

const READING_POLL = "5s";
/** A little longer than a document is waited for, so only a bug reaches it. */
const MAX_READING_POLLS = 150;
/** About a hundred pages at once. Ten long manuals are ten times that. */
const BATCHES_AT_ONCE = 40;
/** More than one means somebody changed something while it was looked at. */
const MAX_LOOKS = 10;

type PointsInput = { analytics?: ContentAnalytics; course: PointCourse };
type Reading = Parameters<typeof readPointBatchStep>[0];

/** Null when no model can read them, however often they're asked. */
async function readPages(reading: Reading) {
  try {
    return await readPointBatchStep(reading);
  } catch (error) {
    if (!isUnusableOutput(error)) {
      throw error;
    }

    await reportFromWorkflow("No model could read a document's pages for their rules", { error });
    return null;
  }
}

/** One page is enough to lose the whole lot, so then each is read alone. */
async function readBatch({ batch, ...run }: Reading) {
  const together = await readPages({ ...run, batch });

  if (together) {
    return { found: together, unread: [] };
  }

  const alone = await Promise.all(
    batch.map(async (page) => ({
      found: batch.length > 1 ? await readPages({ ...run, batch: [page] }) : null,
      page,
    })),
  );

  return {
    found: alone.flatMap(({ found }) => found ?? []),
    unread: alone.flatMap(({ found, page }) => (found ? [] : [page])),
  };
}

/** Whether any page was read: one that says what it said before is skipped. */
export async function readCoursePoints({ analytics, course }: PointsInput): Promise<boolean> {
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
  const read = await inWaves(batches, BATCHES_AT_ONCE, (batch) => readBatch({ ...run, batch }));

  await savePointsStep({
    ...listed,
    course,
    found: read.flatMap(({ found }) => found),
    unread: read.flatMap(({ unread }) => unread),
  });

  return read.some(({ unread }, index) => unread.length < (batches[index]?.length ?? 0));
}

export async function askAboutPoints({ analytics, course }: PointsInput): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  await askQuestionsStep({ analytics, course, workflowRunId });
}

/** Whether the course has anything new from it. */
async function placeCoursePoints({ analytics, course }: PointsInput): Promise<boolean> {
  const { workflowRunId } = getWorkflowMetadata();
  const { lots, startedAt } = await listPointsToPlaceStep(course);

  const placed = await settle(
    "teamsPoints",
    lots.map((points) => placePointsStep({ analytics, course, points, workflowRunId })),
  );

  const failed = placed.flatMap((result, index) => {
    if (result.status === "fulfilled") {
      return [];
    }

    const error: unknown = result.reason;
    return [{ error, points: lots[index] ?? [] }];
  });

  const stopped = failed.find(({ error }) => !isUnusableOutput(error));

  if (stopped) {
    throw stopped.error;
  }

  await endCheckStep({ ...course, startedAt, unjudged: failed.flatMap(({ points }) => points) });
  return placed.some((result) => result.status === "fulfilled" && result.value);
}

/**
 * What every ask on a course ends with. One thing at a time, asking before each what's left: somebody can change a
 * lesson while a document is read. What fails here is still owed. Whether the course has anything new from it: somebody
 * can settle each rule while it's looked for.
 */
export async function lookAtCourse({
  analytics,
  by,
  course,
}: PointsInput & { by: string }): Promise<boolean> {
  const kept: boolean[] = [];

  await repeatUntil({
    done: (look) => look === null,
    run: async () => {
      const look = await takeLookStep({ ...course, by });

      if (look === "reading") {
        kept.push(await readCoursePoints({ analytics, course }));
      }

      if (look === "check") {
        kept.push(await placeCoursePoints({ analytics, course }));
      }

      return look;
    },
    times: MAX_LOOKS,
  });

  return kept.includes(true);
}
