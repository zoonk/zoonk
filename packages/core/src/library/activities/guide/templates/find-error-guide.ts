import { type ActivityContentFor } from "../../activity-templates";
import { type GuidePartState } from "../guide-contract";
import { type GuideBuilder, finish, row, rows, tap } from "../guide-turns";

type Fields = ActivityContentFor<"findError">["fields"];

function worked({ correction, errorStepId, steps }: Fields, found: GuidePartState | null) {
  return [
    rows(
      "number",
      steps.map(({ id, text }) =>
        id === errorStepId && found
          ? row(id, text, found, { note: correction })
          : row(id, text, "plain"),
      ),
    ),
  ];
}

export const findErrorGuide: GuideBuilder<"findError"> = ({ content, words }) => {
  const { fields } = content;

  return {
    opening: [rows("none", [row("problem", fields.problem, "plain")])],
    turns: [
      {
        ask: content.prompt,
        id: "error",
        move: tap(
          fields.steps.map(({ id, text }) => {
            const isCorrect = id === fields.errorStepId;

            return {
              id,
              isCorrect,
              line: isCorrect ? fields.why : words.lineIsRight,
              scene: isCorrect ? worked(fields, "wrong") : null,
              text,
            };
          }),
          words.notHere,
        ),
        scene: worked(fields, null),
        tell: fields.problem,
      },
      finish(content, worked(fields, "wrong")),
    ],
  };
};
