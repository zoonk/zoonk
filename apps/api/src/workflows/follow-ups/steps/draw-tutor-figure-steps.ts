import {
  type FigureTry,
  checkTutorFigure,
  drawTutorFigure,
  finishTutorFigure,
} from "@zoonk/core/lesson-questions/figures/draw-tutor-figure";
import { reportFromWorkflow } from "../../_shared/workflow-report";

async function drawTutorFigureStep(input: Parameters<typeof drawTutorFigure>[0]) {
  "use step";
  return drawTutorFigure(input);
}

async function checkTutorFigureStep(input: Parameters<typeof checkTutorFigure>[0]) {
  "use step";
  return checkTutorFigure(input);
}

async function finishTutorFigureStep(input: Parameters<typeof finishTutorFigure>[0]) {
  "use step";
  await finishTutorFigure(input);
}

async function checkedFigure(input: Parameters<typeof drawTutorFigureStep>[0]) {
  const failed = { status: "failed" as const };

  const drawAndCheck = async (earlier?: Extract<FigureTry, { status: "invalid" }>) => {
    const drawn = await drawTutorFigureStep({ ...input, earlier }).catch(async (error: unknown) => {
      await reportFromWorkflow("Drawing a tutor's picture failed", { error });
      return failed;
    });

    return drawn.status === "valid"
      ? checkTutorFigureStep({ ...input, drawn }).catch(async (error: unknown) => {
          await reportFromWorkflow("Checking a tutor's picture failed", { error });
          return failed;
        })
      : drawn;
  };

  const first = await drawAndCheck();
  return first.status === "invalid" ? drawAndCheck(first) : first;
}

/** Start independent calls together, but publish in reading order even when a later call wins. */
export async function drawInOrder(figureIds: string[], userId: string) {
  const drawings = figureIds.map((figureId) => ({
    figureId,
    result: checkedFigure({ figureId, userId }),
  }));

  for (const { figureId, result } of drawings) {
    // oxlint-disable-next-line no-await-in-loop -- Publication follows screen order.
    await finishTutorFigureStep({ figureId, result: await result });
  }
}
