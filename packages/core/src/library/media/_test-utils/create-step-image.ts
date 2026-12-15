import { drawLibraryImage } from "../_utils/draw-library-image";
import {
  type StepImageOutcome,
  finishStepImage,
  finishStepOptionPicture,
  planStepImage,
  planStepOptionPicture,
} from "../lesson-images";

export async function createStepImage(
  input: Parameters<typeof planStepImage>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepImage(input);

  return plan
    ? finishStepImage({ picture: await drawLibraryImage(plan.input), plan })
    : { status: "none" };
}

export async function createStepOptionPicture(
  input: Parameters<typeof planStepOptionPicture>[0],
): Promise<StepImageOutcome> {
  const plan = await planStepOptionPicture(input);

  return plan
    ? finishStepOptionPicture({ picture: await drawLibraryImage(plan.input), plan })
    : { status: "none" };
}
