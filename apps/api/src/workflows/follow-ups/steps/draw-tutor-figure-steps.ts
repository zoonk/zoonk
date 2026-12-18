import {
  drawTutorFigure,
  finishTutorFigure,
} from "@zoonk/core/lesson-questions/figures/draw-tutor-figure";
import {
  copySharedFigure,
  sharedFigureTarget,
} from "@zoonk/core/lesson-questions/figures/tutor-figures";

export async function drawTutorFigureStep(input: Parameters<typeof drawTutorFigure>[0]) {
  "use step";
  return drawTutorFigure(input);
}

export async function finishTutorFigureStep(input: Parameters<typeof finishTutorFigure>[0]) {
  "use step";
  await finishTutorFigure(input);
}

export async function sharedFigureTargetStep(id: string) {
  "use step";
  return sharedFigureTarget(id);
}

export async function copySharedFigureStep(id: string) {
  "use step";
  return copySharedFigure(id);
}

export async function checkedFigure(input: Parameters<typeof drawTutorFigureStep>[0]) {
  const failed = { status: "failed" as const };

  const first = await drawTutorFigureStep(input).then(
    (drawn) => drawn,
    () => failed,
  );

  return first.status === "invalid"
    ? drawTutorFigureStep({ ...input, earlier: first }).then(
        (drawn) => drawn,
        () => failed,
      )
    : first;
}
