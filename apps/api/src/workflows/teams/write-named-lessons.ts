import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { closeWorkStep, holdNamedLessonsStep } from "./steps/writing-steps";
import { writeLessons } from "./write-lessons";

/** Room comes when a company raises its limit, or a new month opens a bill. */
export const ROOM_WAIT = "6h";
export const MAX_ROOM_WAITS = 140;

type Named = Omit<Parameters<typeof holdNamedLessonsStep>[0], "isFirst">;

export async function writeNamedLessons({
  beside,
  courseId,
  payer,
  requestId,
}: Named): Promise<void> {
  await repeatUntil({
    done: (waiting: readonly string[]) => waiting.length === 0,
    run: async (previous) => {
      const { held, waiting } = await holdNamedLessonsStep({
        beside,
        courseId,
        isFirst: previous === undefined,
        payer,
        requestId,
      });

      await writeLessons(held);
      return waiting;
    },
    times: MAX_ROOM_WAITS,
    wait: async () => {
      // Asking again for what waits says why it does.
      await closeWorkStep({ by: requestId, courseId, organizationId: payer.organizationId });
      await sleep(ROOM_WAIT);
    },
  });
}
