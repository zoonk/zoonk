import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import { type GuideBuilder, finish, look, pick } from "../guide-turns";

type Fields = ActivityContentFor<"codeTracer">["fields"];

/** A long run is joined shortly before each question. */
const LINES_BEFORE_PAUSE = 3;

/** Each watched value after a step: a step lists only what it changed. */
function valuesAt({ trace }: Fields, step: number): ReadonlyMap<string, string> {
  return new Map(
    trace
      .slice(0, step + 1)
      .flatMap(({ values }) => values.map(({ name, value }) => [name, String(value)] as const)),
  );
}

function program(fields: Fields, step: number, asked: string | null = null): GuideBlock[] {
  const values = valuesAt(fields, asked === null ? step : step - 1);
  const changed = new Set(fields.trace[step]?.values.map(({ name }) => name));

  return [
    ...(fields.input?.length
      ? [{ kind: "screen" as const, label: null, lines: fields.input }]
      : []),
    {
      kind: "code",
      label: null,
      language: fields.language,
      lines: fields.code
        .split("\n")
        .map((text, index) => ({
          gap: null,
          state: index + 1 === fields.trace[step]?.line ? "now" : "plain",
          text,
        })),
      values: fields.watch.map((name) => ({
        name,
        state: name === asked || (asked === null && changed.has(name)) ? "now" : "plain",
        value: name === asked ? null : (values.get(name) ?? null),
      })),
    },
  ];
}

export const codeTracerGuide: GuideBuilder<"codeTracer"> = ({ content }) => {
  const { fields } = content;
  const { pauses, trace } = fields;
  const stops = new Map(pauses.map((pause) => [pause.step, pause]));

  const isShown = (step: number) =>
    Array.from({ length: LINES_BEFORE_PAUSE + 1 }, (_, ahead) => step + ahead).some((later) =>
      stops.has(later),
    );

  return {
    opening: program(fields, -1),
    turns: [
      ...trace.flatMap((_, step): GuideTurn[] => {
        const pause = stops.get(step);

        if (!pause) {
          return isShown(step) ? [look(`line:${step}`, null, program(fields, step))] : [];
        }

        const value = valuesAt(fields, step).get(pause.variable);

        return [
          {
            ask: pause.question,
            id: `pause:${step}`,
            move: pick(
              pause.options.map(({ id, text }) => {
                const isCorrect = text.trim() === value;
                return { id, isCorrect, scene: isCorrect ? program(fields, step) : null, text };
              }),
              true,
            ),
            scene: program(fields, step, pause.variable),
            tell: null,
          },
        ];
      }),
      finish(content, program(fields, trace.length - 1)),
    ],
  };
};
