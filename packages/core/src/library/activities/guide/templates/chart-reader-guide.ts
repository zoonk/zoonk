import { type GuideBlock } from "../guide-contract";
import { type GuideBuilder, finish, freeTool, offer, pick, tool } from "../guide-turns";

export const chartReaderGuide: GuideBuilder<"chartReader"> = ({
  content,
  format,
  order,
  words,
}) => {
  const { check, fields } = content;
  const { points, spans, yUnit } = fields;
  const asked = "output" in check ? check.output : undefined;
  const span = spans.find(({ id }) => id === asked) ?? spans[0];

  const read = points
    .filter(({ x }) => x === span?.from || x === span?.to)
    .map((point) => ({ ...point, id: String(point.x) }));

  /** The chart with the stretch it's about lit, and what's been read off it. */
  const measured = (count: number): GuideBlock[] => [
    tool({ work: { selected: span ? [span.id] : [] } }),
    ...(count === 0
      ? []
      : [
          {
            facts: read
              .slice(0, count)
              .map(({ id, y }) => ({
                label: id,
                state: "plain" as const,
                value: format(y, yUnit),
              })),
            kind: "facts" as const,
          },
        ]),
  ];

  const others = points.map((point) => ({ ...point, id: String(point.x) }));

  return {
    opening: [tool()],
    turns: [
      ...read.map((point, index) => {
        const different = others.filter((other) => other.y !== point.y);

        return {
          ask: words.valueAt(point.id),
          id: `point:${point.id}`,
          move: pick(
            offer(point, different, { order }).map((offered) => ({
              id: offered.id,
              isCorrect: offered === point,
              line: offered === point ? null : words.thatIs(offered.id),
              scene: offered === point ? measured(index + 1) : null,
              text: format(offered.y, yUnit),
            })),
          ),
          scene: measured(index),
          tell: null,
        };
      }),
      finish(content, measured(read.length)),
      freeTool(words.free),
    ],
  };
};
