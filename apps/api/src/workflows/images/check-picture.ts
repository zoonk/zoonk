import { type PictureRedraw } from "@zoonk/core/library/media/check-image-asset";
import { drawWithoutFlaw } from "@zoonk/core/library/media/resolve-picture";
import {
  discardUnshownFileStep,
  findOwedMediaCheckStep,
  recordFailedMediaCheckStep,
} from "../_shared/media-check-steps";
import { acquireRunToken } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";
import {
  type PictureAnalytics,
  checkPictureStep,
  planPictureAgainStep,
  redrawPictureStep,
  removePictureStep,
  replacePictureStep,
} from "./steps/picture-check-steps";

/** `failed`: the check gave up and its failure was counted, so the daily sweep retries it or stops. */
export type PictureCheckStatus =
  | "failed"
  | "missing"
  | "passed"
  | "removed"
  | "replaced"
  | "skipped";

async function redrawPicture({
  analytics,
  assetId,
  findings,
}: {
  analytics?: PictureAnalytics;
  assetId: string;
  findings: string[];
}): Promise<PictureRedraw | null> {
  const scene = await planPictureAgainStep({ analytics, assetId, findings });

  return drawWithoutFlaw({
    corrections: findings,
    draw: (corrections) => redrawPictureStep({ analytics, assetId, corrections, scene }),
  });
}

/**
 * A rejected picture is planned again from what its check found and drawn again, and keeps that
 * redraw only if it passes its own check. Otherwise it's taken out of use, also when no redraw can
 * be used or a redraw step runs out of retries.
 */
async function checkOwedPicture({
  analytics,
  assetId,
}: {
  analytics?: PictureAnalytics;
  assetId: string;
}): Promise<PictureCheckStatus> {
  const check = await checkPictureStep({ analytics, assetId });

  if (check.status !== "rejected") {
    return check.status;
  }

  const { findings } = check;

  const redraw = await redrawPicture({ analytics, assetId, findings }).catch(
    async (error: unknown) => {
      await reportFromWorkflow("Redrawing a rejected picture failed", { error });
      return null;
    },
  );

  if (!redraw) {
    await removePictureStep(assetId);
    return "removed";
  }

  try {
    const recheck = await checkPictureStep({ analytics, assetId, redraw }).catch(
      async (error: unknown) => {
        await reportFromWorkflow("Checking a redrawn picture failed", { error });
        return null;
      },
    );

    if (recheck?.status !== "passed") {
      await removePictureStep(assetId);
      return "removed";
    }

    await replacePictureStep({ assetId, redraw });
    return "replaced";
  } finally {
    await discardUnshownFileStep({ url: redraw.url });
  }
}

/**
 * Every run checking a picture holds its token, since two checks at once could each remove the
 * redraw the other just showed. A second run waits, so a lesson that asked for the same picture
 * shows it once the first check ends.
 */
export async function checkPicture(input: {
  analytics?: PictureAnalytics;
  assetId: string;
}): Promise<PictureCheckStatus> {
  using claim = await acquireRunToken(`picture-check:${input.assetId}`);

  const owed = claim.conflict
    ? null
    : await findOwedMediaCheckStep({ assetId: input.assetId, kind: "image" });

  if (!owed) {
    return "skipped";
  }

  try {
    return await checkOwedPicture(input);
  } catch (error) {
    if (await recordFailedMediaCheckStep({ ...owed, assetId: input.assetId })) {
      await reportFromWorkflow("Checking a picture ran out of tries", { error });
    }

    return "failed";
  }
}
