import { type ClassFigure } from "@zoonk/ai/tasks/schools/school-class-schema";
import { cn } from "@zoonk/ui/lib/utils";
import { Drawing, Hatch, LETTER, LINE, TEXT, Word, toLines, toWidth } from "./figure-parts";

/** One square of a grid, in the drawing's own units. */
const SQUARE = 30;
/** Room around a grid for the names of lines that end at its edge. */
const EDGE = 18;
const NAME_GAP = 12;
const STRIP = { gap: 14, height: 30, label: 64, width: 420 };
const BAR = { gap: 26, height: 130, room: 24, width: 46 };
/** From a line of text's middle to its baseline. */
const BASELINE = 5;
const ICON_ROOM = 4;
/** Under a bar chart, for the names. */
const NAMES_ROOM = 40;
const NAME_DROP = 20;
const VALUE_GAP = 6;

type Icons = readonly { look: string; url: string }[];
type Grid = Extract<ClassFigure, { kind: "grid" }>;
type Strips = Extract<ClassFigure, { kind: "strips" }>;
type Bars = Extract<ClassFigure, { kind: "bars" }>;
type Table = Extract<ClassFigure, { kind: "table" }>;

function GridMark({
  icons,
  mark,
  side,
}: {
  icons: Icons;
  mark: Grid["marks"][number];
  /** From the drawing's edge to the first square. */
  side: number;
}) {
  const icon = icons.find(({ look }) => look === mark.look);
  const at = { x: side + mark.column * SQUARE, y: EDGE + mark.row * SQUARE };

  return icon ? (
    <image
      height={SQUARE - ICON_ROOM}
      href={icon.url}
      width={SQUARE - ICON_ROOM}
      x={at.x + ICON_ROOM / 2}
      y={at.y + ICON_ROOM / 2}
    />
  ) : (
    <Word isStrong x={at.x + SQUARE / 2} y={at.y + SQUARE / 2 + BASELINE}>
      {mark.text ?? mark.look}
    </Word>
  );
}

/** Just past the line's upper end, where an axis has its name and lines that cross are apart again. */
function findNamePlace({
  name,
  side,
  ...line
}: Pick<Grid["lines"][number], "from" | "to"> & { name: string; side: number }) {
  const isUpward = line.to.row <= line.from.row;
  const end = isUpward ? line.to : line.from;
  const start = isUpward ? line.from : line.to;
  const across = end.column - start.column;
  const down = end.row - start.row;
  const length = Math.hypot(across, down) || 1;
  // It's centered on its place, so past the end of a flat line a long one needs half of itself more.
  const past = NAME_GAP + (toWidth(name) - LETTER) / 2;

  return {
    x: side + end.column * SQUARE + (across / length) * past,
    y: EDGE + end.row * SQUARE + (down / length) * NAME_GAP + TEXT / 3,
  };
}

function GridFigure({ figure, icons, label }: { figure: Grid; icons: Icons; label: string }) {
  const { columns, lines, marks, rows } = figure;
  const longest = Math.max(0, ...lines.map((line) => toWidth(line.label ?? "")));
  // A name goes past its line's end, which may be the grid's own edge.
  const side = Math.max(EDGE, NAME_GAP + longest);
  const width = columns * SQUARE + side * 2;
  const height = rows * SQUARE + EDGE * 2;
  const x = (column: number) => side + column * SQUARE;
  const y = (row: number) => EDGE + row * SQUARE;

  return (
    <Drawing height={height} label={label} width={width}>
      <g strokeOpacity="0.45" strokeWidth="0.8">
        {Array.from({ length: columns + 1 }, (_, column) => (
          <line key={column} x1={x(column)} x2={x(column)} y1={y(0)} y2={y(rows)} />
        ))}
        {Array.from({ length: rows + 1 }, (_, row) => (
          <line key={row} x1={x(0)} x2={x(columns)} y1={y(row)} y2={y(row)} />
        ))}
      </g>
      {lines.map(({ from, label: name, to }, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- Two lines may run between the same points, and a drawing never reorders.
        <g key={index}>
          <line
            strokeLinecap="round"
            strokeWidth="2.6"
            x1={x(from.column)}
            x2={x(to.column)}
            y1={y(from.row)}
            y2={y(to.row)}
          />
          {name && (
            <Word isStrong {...findNamePlace({ from, name, side, to })}>
              {name}
            </Word>
          )}
        </g>
      ))}
      {marks.map((mark) => (
        <GridMark icons={icons} key={`${mark.column}:${mark.row}`} mark={mark} side={side} />
      ))}
    </Drawing>
  );
}

function StripsFigure({
  figure: { strips },
  id,
  label,
}: {
  figure: Strips;
  id: string;
  label: string;
}) {
  const longest = Math.max(...strips.map((strip) => toWidth(strip.label)));
  const isBeside = longest <= STRIP.label;
  const room = longest > 0 && isBeside ? STRIP.label : 0;

  // A short name stands beside its strip, and a longer one above it, as many lines as it takes.
  const names = strips.map((strip) =>
    isBeside ? [] : toLines({ text: strip.label, width: STRIP.width }),
  );

  const tops = strips.map(
    (_, row) => row * (STRIP.height + STRIP.gap) + names.slice(0, row + 1).flat().length * LINE + 1,
  );

  const height = strips.length * (STRIP.height + STRIP.gap) + names.flat().length * LINE;

  return (
    <Drawing height={height} label={label} width={STRIP.width + room + 2}>
      <Hatch id={id} />
      {strips.map((strip, row) => {
        const top = tops[row] ?? 0;
        const lines = names[row] ?? [];
        const part = STRIP.width / strip.parts;

        return (
          <g key={`${strip.label}:${strip.parts}:${strip.shaded}`}>
            {isBeside ? (
              <Word anchor="start" x={0} y={top + STRIP.height / 2 + BASELINE}>
                {strip.label}
              </Word>
            ) : (
              lines.map((line, index) => (
                <Word
                  anchor="start"
                  key={line}
                  x={0}
                  y={top - (lines.length - index) * LINE + TEXT - 1}
                >
                  {line}
                </Word>
              ))
            )}
            {Array.from({ length: strip.parts }, (_, index) => (
              <rect
                fill={index < strip.shaded ? `url(#${id})` : "none"}
                height={STRIP.height}
                key={index}
                strokeWidth="1.4"
                width={part}
                x={room + 1 + index * part}
                y={top}
              />
            ))}
          </g>
        );
      })}
    </Drawing>
  );
}

function BarsFigure({
  figure: { labels, unit, values },
  id,
  label,
}: {
  figure: Bars;
  id: string;
  label: string;
}) {
  const most = Math.max(1, ...values);
  const words = labels.flatMap((name) => name.split(/\s+/u));
  const slot = Math.max(BAR.width + BAR.gap, ...words.map((word) => toWidth(word) + LETTER));
  const names = labels.map((name) => toLines({ text: name, width: slot - LETTER }));
  const extra = (Math.max(1, ...names.map((lines) => lines.length)) - 1) * LINE;
  const width = Math.max(values.length * slot + BAR.gap, toWidth(unit));

  return (
    <Drawing height={BAR.height + NAMES_ROOM + extra} label={label} width={width}>
      <Hatch id={id} />
      <Word anchor="start" x={0} y={TEXT}>
        {unit}
      </Word>
      {values.map((value, index) => {
        const tall = (value / most) * (BAR.height - BAR.room * 2);
        const left = BAR.gap / 2 + index * slot + (slot - BAR.width) / 2;
        const middle = left + BAR.width / 2;

        return (
          <g key={labels[index]}>
            <rect
              fill={`url(#${id})`}
              height={tall}
              strokeWidth="1.4"
              width={BAR.width}
              x={left}
              y={BAR.height - tall}
            />
            <Word isStrong x={middle} y={BAR.height - tall - VALUE_GAP}>
              {value}
            </Word>
            {names[index]?.map((line, at) => (
              <Word key={line} x={middle} y={BAR.height + NAME_DROP + at * LINE}>
                {line}
              </Word>
            ))}
          </g>
        );
      })}
      <line x1="0" x2={width} y1={BAR.height} y2={BAR.height} />
    </Drawing>
  );
}

/** Empty cells are the student's to fill in, so each row is tall enough to write in. */
function TableFigure({
  className,
  figure: { headers, rows },
}: {
  className?: string;
  figure: Table;
}) {
  return (
    <table className={cn(className)} data-slot="class-table">
      <thead>
        <tr>
          {headers.map((header, column) => (
            // oxlint-disable-next-line react/no-array-index-key -- A table never reorders, and a corner cell is empty.
            <th key={column} scope="col">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Two rows may say the same.
          <tr key={index}>
            {row.map((cell, column) => (
              // oxlint-disable-next-line react/no-array-index-key -- See above.
              <td key={column}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A figure of a class's question, drawn from its data: the same on a screen and on paper, in black alone. */
export function ClassFigureView({
  className,
  figure,
  icons,
  id,
  label,
}: {
  className?: string;
  figure: ClassFigure;
  icons: Icons;
  /** One for each drawing on a page. */
  id: string;
  /** What it is, for someone who can't see it: the question it's under. */
  label: string;
}) {
  switch (figure.kind) {
    case "table":
      return <TableFigure className={className} figure={figure} />;
    case "grid":
      return <GridFigure figure={figure} icons={icons} label={label} />;
    case "strips":
      return <StripsFigure figure={figure} id={id} label={label} />;
    case "bars":
      return <BarsFigure figure={figure} id={id} label={label} />;
    default:
      return figure satisfies never;
  }
}
