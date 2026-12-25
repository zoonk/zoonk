import { db, eq, tables } from "@zoonk/db";
import { type LibraryImageRequest, drawLibraryImage } from "../_utils/draw-library-image";
import {
  type StepImageOutcome,
  finishStepImage,
  finishStepOptionPicture,
  planStepImage,
  planStepOptionPicture,
} from "../lesson-images";

/** A drawing whose check passed, as the workflow hands it over. */
async function drawChecked(input: LibraryImageRequest) {
  const picture = await drawLibraryImage(input);

  if (picture) {
    await db
      .update(tables.mediaAssets)
      .set({ checkOwedAt: null })
      .where(eq(tables.mediaAssets.id, picture.assetId));
  }

  return picture;
}

export async function createStepImage(
  input: Parameters<typeof planStepImage>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepImage(input);

  return plan
    ? finishStepImage({ picture: await drawChecked(plan.input), plan })
    : { status: "none" };
}

export async function createStepOptionPicture(
  input: Parameters<typeof planStepOptionPicture>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepOptionPicture(input);

  return plan
    ? finishStepOptionPicture({ picture: await drawChecked(plan.input), plan })
    : { status: "none" };
}
