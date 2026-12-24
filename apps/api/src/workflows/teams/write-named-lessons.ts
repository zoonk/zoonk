import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { holdNamedLessonsStep } from "./steps/writing-steps";
import { writeLessons } from "./write-lessons";

/** A company raises its limit, or a new month opens a bill with room. */
export const ROOM_WAIT = "6h";
export const MAX_ROOM_WAITS = 140;

type Named = Parameters<typeof holdNamedLessonsStep>[0];

/** Its lessons, each once there's room for it on whoever's bill it's on. */
export async function writeNamedLessons({
  beside,
  courseId,
  payer,
  requestId,
}: Named): Promise<void> {
  await repeatUntil({
    done: (waiting: readonly string[]) => waiting.length === 0,
    run: async () => {
      const { held, waiting } = await holdNamedLessonsStep({ beside, courseId, payer, requestId });
      await writeLessons(held);
      return waiting;
    },
    times: MAX_ROOM_WAITS,
    wait: () => sleep(ROOM_WAIT),
  });
}
