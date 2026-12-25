import { type ActivityContentFor } from "../../activity-templates";
import { GAP, type GapStep, fillGap } from "../../templates/_utils/gap-steps";
import { testFormulaExamples } from "../../templates/_utils/pattern-checks";
import { type GuideBlock, type GuidePartState, type GuideTurn } from "../guide-contract";
import {
  type GuideBuilder,
  type GuideInput,
  cell,
  freeTool,
  pick,
  table,
  tool,
} from "../guide-turns";

type StepWithResults<TShown> = Omit<GapStep, "others"> & {
  others: (GapStep["others"][number] & { shows?: TShown })[];
  shows?: TShown;
};

/** What's drawn around one step: the code with something in its gap, and what running it shows. */
type Draw<TShown> = (
  code: { filled: string | null; state?: GuidePartState; text: string },
  shows?: TShown,
) => GuideBlock[];

/** A program, a query or a pattern, with its gap open or holding what was put in it. */
function codeBlock(
  language: string,
  label: string | null,
  { filled, state = "plain", text }: Parameters<Draw<unknown>>[0],
): GuideBlock {
  return {
    kind: "code",
    label,
    language,
    lines: text.split("\n").map((line) => {
      const at = line.indexOf(GAP);

      return at === -1
        ? { gap: null, state: "plain", text: line }
        : { gap: { at, text: filled }, state, text: line.replace(GAP, "") };
    }),
    values: [],
  };
}

/** One step: one piece to pick, or a few to press in order. */
function gapTurn<TShown>(
  { answer, ask, code, others, shows, tell, why }: StepWithResults<TShown>,
  index: number,
  {
    draw,
    order,
    sofar,
  }: {
    draw: Draw<TShown>;
    order: GuideInput<"codeRunner">["order"];
    /** What it showed before this step, for something each step only adds to. */
    sofar?: TShown;
  },
): GuideTurn {
  const id = `step:${index}`;
  const right = answer.map((text, place) => ({ id: `right:${place}`, text }));
  const wrong = others.map((other, place) => ({ ...other, id: `other:${place}` }));
  const base = { ask, id, scene: draw({ filled: null, text: code }, sofar), tell };
  const done = draw({ filled: answer.join(""), text: code }, shows);

  if (answer.length === 1) {
    return {
      ...base,
      move: pick(
        order(
          [
            ...right.map((piece) => ({ ...piece, isCorrect: true, line: why, scene: done })),
            ...wrong.map(({ id: other, line, shows: result, text }) => ({
              id: other,
              line,
              scene: draw({ filled: text, state: "wrong", text: code }, result),
              text,
            })),
          ],
          id,
        ),
        true,
      ),
    };
  }

  return {
    ...base,
    move: {
      kind: "build",
      line: why,
      order: right.map((piece, place) => ({
        id: piece.id,
        scene:
          place === right.length - 1
            ? done
            : draw({ filled: answer.slice(0, place + 1).join(""), text: code }, sofar),
      })),
      pieces: order(
        [
          ...right.map((piece) => ({ ...piece, line: ask })),
          ...wrong.map(({ id: other, line, text }) => ({ id: other, line, text })),
        ],
        id,
      ),
    },
  };
}

function screen(label: string | null, shows = ""): GuideBlock {
  return { kind: "screen", label, lines: shows.split("\n") };
}

/** A finished program is the learner's to change anywhere, not only where its last piece went. */
function everyLine(code: string): number[] {
  return code.split("\n").map((_, index) => index + 1);
}

export const codeRunnerGuide: GuideBuilder<"codeRunner"> = ({ content, order, words }) => {
  const { example, fileName = null, free, language, solution, steps } = content.fields;

  if (!steps) {
    return { turns: [] };
  }

  const draw: Draw<string> = (code, shows) => [
    codeBlock(language, fileName, code),
    screen(null, shows),
  ];

  const first = example && draw({ filled: null, text: example.code });

  return {
    ...(example &&
      first && {
        after: draw({ filled: null, text: example.code }, example.shows),
        opening: first,
        press: "run" as const,
      }),
    turns: [
      ...steps.map((step, index) =>
        gapTurn(step, index, { draw, order, sofar: steps[index - 1]?.shows ?? example?.shows }),
      ),
      {
        ...freeTool(free ?? words.free, [
          tool({
            explores: true,
            fields: { ...content.fields, editableLines: everyLine(solution) },
          }),
        ]),
        tell: "explanation" in content.check ? content.check.explanation : null,
      },
    ],
  };
};

type SqlFields = ActivityContentFor<"sqlPlayground">["fields"];
type QueryRows = Omit<SqlFields["expected"], "orderMatters">;

function dataTable(id: string, title: string | null, { columns, rows }: QueryRows): GuideBlock {
  return {
    columns: columns.map((text) => ({ id: `${id}:${text}`, state: "plain", text })),
    id,
    isCode: true,
    kind: "table",
    rows: rows.map((row, index) =>
      row.map((value, column) =>
        cell(
          `${id}:${index}:${column}`,
          value === null ? "NULL" : String(value),
          "plain",
          typeof value === "number",
        ),
      ),
    ),
    state: "plain",
    title,
  };
}

export const sqlPlaygroundGuide: GuideBuilder<"sqlPlayground"> = ({ content, order, words }) => {
  const { example, free, steps, tables } = content.fields;

  if (!steps) {
    return { turns: [] };
  }

  const sources = tables.map(({ columns, name, rows }) =>
    dataTable(name, name, { columns: columns.map((column) => column.name), rows }),
  );

  const draw: Draw<QueryRows> = (code, shows) => [
    ...sources,
    codeBlock("sql", null, code),
    ...(shows ? [dataTable("result", null, shows)] : []),
  ];

  return {
    ...(example && {
      after: draw({ filled: null, text: example.code }, example.shows),
      opening: draw({ filled: null, text: example.code }),
      press: "run" as const,
    }),
    turns: [
      ...steps.map((step, index) => gapTurn(step, index, { draw, order })),
      {
        ...freeTool(free ?? words.free),
        tell: "explanation" in content.check ? content.check.explanation : null,
      },
    ],
  };
};

type PatternFields = ActivityContentFor<"patternTester">["fields"];
type Regex = Extract<PatternFields, { mode: "regex" }>;
type Formula = Extract<PatternFields, { mode: "formula" }>;

const FITS = "✓";
const MISSES = "✗";

function outcome(isRight: boolean): GuidePartState {
  return isRight ? "done" : "wrong";
}

/** Which examples a pattern let in when it was published, as the program would say it. */
function samples({ shouldMatch, shouldNotMatch }: Regex, accepted: readonly boolean[]): GuideBlock {
  return {
    facts: [...shouldMatch, ...shouldNotMatch].map((sample, index) => ({
      label: `\`${sample}\``,
      state: "plain",
      value: accepted[index] ? FITS : MISSES,
    })),
    kind: "facts",
  };
}

/** What a formula gives for each example, and whether it should, once a piece is in. */
function results(
  { examples, tolerance }: Formula,
  {
    format,
    isAnswered,
    pattern,
  }: { format: GuideInput<"patternTester">["format"]; isAnswered: boolean; pattern: string },
): GuideBlock {
  const tested = testFormulaExamples(pattern, {
    examples: examples.map(({ inputs, output }) => ({
      inputs: Object.fromEntries(inputs.map(({ name, value }) => [name, value])),
      output,
    })),
    tolerance,
  });

  const names = examples[0]?.inputs.map(({ name }) => name) ?? [];

  return table(
    [...names, "="],
    examples.map(({ inputs }, index) => {
      const { passes = false, value = null } = tested[index] ?? {};

      return [
        ...inputs.map(({ name, value: input }) =>
          cell(`${index}:${name}`, format(input), "plain", true),
        ),
        cell(
          `${index}:result`,
          value === null ? null : format(value),
          isAnswered ? outcome(passes) : "plain",
          true,
        ),
      ];
    }),
  );
}

type PatternInput = Pick<GuideInput<"patternTester">, "format" | "order">;

/** While a gap is open, what's shown is what the pattern did before it. */
function regexTurns(fields: Regex, { order }: PatternInput) {
  const { example, steps = [] } = fields;

  const draw: Draw<boolean[]> = (code, accepted) => [
    codeBlock("text", null, code),
    ...(accepted ? [samples(fields, accepted)] : []),
  ];

  return {
    ...(example && { opening: draw({ filled: null, text: example.code }, example.shows) }),
    turns: steps.map((step, index) =>
      gapTurn(step, index, { draw, order, sofar: steps[index - 1]?.shows ?? example?.shows }),
    ),
  };
}

function formulaTurns(fields: Formula, { format, order }: PatternInput) {
  const { example, steps = [] } = fields;

  const draw: Draw<string> = (code, before) => {
    const isAnswered = code.filled !== null;
    const pattern = code.filled === null ? before : fillGap(code.text, [code.filled]);

    return [
      codeBlock("text", null, code),
      ...(pattern ? [results(fields, { format, isAnswered, pattern })] : []),
    ];
  };

  const before = [example?.code, ...steps.map(({ answer, code }) => fillGap(code, answer))];

  return {
    ...(example && { opening: draw({ filled: null, text: example.code }, example.code) }),
    turns: steps.map(({ others, shows: _none, ...step }, index) =>
      gapTurn({ ...step, others: others.map(({ line, text }) => ({ line, text })) }, index, {
        draw,
        order,
        sofar: before[index],
      }),
    ),
  };
}

export const patternTesterGuide: GuideBuilder<"patternTester"> = ({ content, words, ...input }) => {
  const { fields } = content;

  if (!fields.steps) {
    return { turns: [] };
  }

  const { turns, ...opening } =
    fields.mode === "regex" ? regexTurns(fields, input) : formulaTurns(fields, input);

  return {
    ...opening,
    turns: [
      ...turns,
      {
        ...freeTool(words.free),
        tell: "explanation" in content.check ? content.check.explanation : null,
      },
    ],
  };
};
