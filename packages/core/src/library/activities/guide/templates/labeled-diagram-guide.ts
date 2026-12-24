import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBuilder, finish, offer, pick, row, rows } from "../guide-turns";

type Fields = ActivityContentFor<"labeledDiagram">["fields"];

const PICTURE = { kind: "picture" } as const;

function mixUpOf({ mixUps }: Fields, first: string, second: string): string | null {
  return (
    mixUps.find(({ labels }) => labels.includes(first) && labels.includes(second))?.feedback ?? null
  );
}

export const labeledDiagramGuide: GuideBuilder<"labeledDiagram"> = ({ content, order, words }) => {
  const { fields } = content;
  const names = [...fields.parts.map(({ label }) => label), ...fields.distractors];

  return {
    opening: [PICTURE],
    turns: [
      ...fields.parts.map(({ label }, index) => {
        // The names people mix up with this one come before any other.
        const others = names
          .filter((name) => name !== label)
          .toSorted(
            (first, second) =>
              Number(mixUpOf(fields, label, second) !== null) -
              Number(mixUpOf(fields, label, first) !== null),
          )
          .slice(0, 2)
          .map((name) => ({ id: name }));

        return {
          ask: words.numberIs(index + 1),
          id: `part:${index + 1}`,
          move: pick(
            offer({ id: label }, others, { order }).map(({ id }) => ({
              id,
              isCorrect: id === label,
              line: id === label ? null : mixUpOf(fields, label, id),
              text: id,
            })),
          ),
          scene: [PICTURE],
          tell: null,
        };
      }),
      finish(content, [
        PICTURE,
        rows(
          "number",
          fields.parts.map(({ label }) => row(label, label, "done")),
        ),
      ]),
    ],
  };
};
