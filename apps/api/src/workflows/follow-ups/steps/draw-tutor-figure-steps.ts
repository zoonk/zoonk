import {
  type FigureTry,
  checkTutorFigure,
  drawTutorFigure,
  finishTutorFigure,
} from "@zoonk/core/lesson-questions/figures/draw-tutor-figure";

async function drawTutorFigureStep(input: Parameters<typeof drawTutorFigure>[0]) {
  "use step";
  return drawTutorFigure(input);
}

async function checkTutorFigureStep(input: Parameters<typeof checkTutorFigure>[0]) {
  "use step";
  return checkTutorFigure(input);
}

export async function finishTutorFigureStep(input: Parameters<typeof finishTutorFigure>[0]) {
  "use step";
  await finishTutorFigure(input);
}

export async function checkedFigure(input: Parameters<typeof drawTutorFigureStep>[0]) {
  const failed = { status: "failed" as const };

  const drawAndCheck = async (earlier?: Extract<FigureTry, { status: "invalid" }>) => {
    const drawn = await drawTutorFigureStep({ ...input, earlier }).then(
      (result) => result,
      () => failed,
    );

    return drawn.status === "valid"
      ? checkTutorFigureStep({ ...input, drawn }).then(
          (result) => result,
          () => failed,
        )
      : drawn;
  };

  const first = await drawAndCheck();
  return first.status === "invalid" ? drawAndCheck(first) : first;
}
