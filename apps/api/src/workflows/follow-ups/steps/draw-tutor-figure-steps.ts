import {
  drawTutorFigure,
  finishTutorFigure,
} from "@zoonk/core/lesson-questions/figures/draw-tutor-figure";

export async function drawTutorFigureStep(input: Parameters<typeof drawTutorFigure>[0]) {
  "use step";
  return drawTutorFigure(input);
}

export async function finishTutorFigureStep(input: Parameters<typeof finishTutorFigure>[0]) {
  "use step";
  await finishTutorFigure(input);
}
