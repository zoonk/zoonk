import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock } from "../guide-contract";
import { type GuideBuilder, finish, pick, row, rows } from "../guide-turns";

type Step = ActivityContentFor<"stepSolver">["fields"]["steps"][number];

function work(steps: readonly Step[]): GuideBlock[] {
  return steps.length === 0
    ? []
    : [
        rows(
          "none",
          steps.map(({ id, math }) => row(id, math, "done")),
        ),
      ];
}

export const stepSolverGuide: GuideBuilder<"stepSolver"> = ({ content }) => {
  const { problem, steps } = content.fields;

  return {
    turns: [
      ...steps.map((step, index) => ({
        ask: step.prompt,
        id: `step:${step.id}`,
        move: pick(
          step.choices.map(({ id, isCorrect, reason, text }) => ({
            id,
            isCorrect,
            line: reason,
            scene: isCorrect ? work(steps.slice(0, index + 1)) : null,
            text,
          })),
        ),
        scene: work(steps.slice(0, index)),
        tell: problem,
      })),
      finish(content, work(steps)),
    ],
  };
};
