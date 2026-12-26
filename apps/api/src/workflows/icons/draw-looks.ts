import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { claimLessonIconsStep } from "../marks/steps/lesson-marks-steps";
import { drawIcon } from "./draw-icon";
import { areIconsDrawnStep } from "./steps/look-icon-steps";

const WAIT_INTERVAL = "5s";
const MAX_WAITS = 24;

/** Draws each look the library doesn't have, and waits for one another lesson is drawing now. */
export async function drawLooks({
  analytics,
  needs,
  runId,
}: {
  analytics: Parameters<typeof drawIcon>[0]["analytics"];
  needs: IconNeed[];
  runId: string;
}): Promise<void> {
  if (needs.length === 0) {
    return;
  }

  const claims = await claimLessonIconsStep({
    needs,
    readers: { ownerId: null, teamId: null },
    runId,
  });

  await Promise.all(
    claims.filter(({ claimed }) => claimed).map((claim) => drawIcon({ analytics, claim })),
  );

  await repeatUntil({
    done: (isDrawn) => isDrawn,
    run: () => areIconsDrawnStep(needs.map(({ name }) => name)),
    times: MAX_WAITS,
    wait: () => sleep(WAIT_INTERVAL),
  });
}
