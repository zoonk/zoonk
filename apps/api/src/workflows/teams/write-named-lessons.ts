import { sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { closeWorkStep, holdNamedLessonsStep } from "./steps/writing-steps";
import { writeLessons } from "./write-lessons";

/** Room comes when a company raises its limit, or a new month opens a bill. */
const ROOM_WAIT = "6h";
const MAX_ROOM_WAITS = 140;

type Named = Omit<Parameters<typeof holdNamedLessonsStep>[0], "isFirst"> & {
  analytics?: ContentAnalytics;
};

/** False when nothing of it was left to write once room came: somebody else did, or put the course away. */
export async function writeNamedLessons({
  analytics,
  beside,
  courseId,
  payer,
  requestId,
}: Named): Promise<boolean> {
  const { isOver } = await repeatUntil({
    done: ({ waiting }) => waiting.length === 0,
    run: async (previous?: { isOver: boolean; waiting: string[] }) => {
      const isFirst = previous === undefined;

      const { held, waiting } = await holdNamedLessonsStep({
        beside,
        courseId,
        isFirst,
        payer,
        requestId,
      });

      await writeLessons(held, { analytics });
      return { isOver: !isFirst && held.length === 0, waiting };
    },
    times: MAX_ROOM_WAITS,
    wait: async () => {
      // Asking again for what waits says why it does.
      await closeWorkStep({ by: requestId, courseId, organizationId: payer.organizationId });
      await sleep(ROOM_WAIT);
    },
  });

  return !isOver;
}
