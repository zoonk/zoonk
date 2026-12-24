import { type ClassFigure } from "@zoonk/ai/tasks/schools/school-class-schema";
import { cn } from "@zoonk/ui/lib/utils";

/** One square of a grid, in the drawing's own units. */
const SQUARE = 30;
/** Room around a grid for the names of lines that end at its edge. */
const EDGE = 18;
const NAME_GAP = 12;
const STRIP = { gap: 14, height: 30, label: 64, width: 420 };
const BAR = { gap: 26, height: 130, room: 24, width: 46 };
const TEXT = 14;
/** From a line of text's middle to its baseline. */
const BASELINE = 5;
const WEIGHT = { plain: 500, strong: 700 };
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

/** Hatched, not gray: an office laser prints gray as dots, and a copy of a copy loses them. */
function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern
        height="6"
        id={id}
        patternTransform="rotate(45)"
        patternUnits="userSpaceOnUse"
        width="6"
      >
        <line stroke="currentColor" strokeWidth="2.4" x1="0" x2="0" y1="0" y2="6" />
      </pattern>
    </defs>
  );
}

function Drawing({
  children,
  height,
  label,
  width,
}: {
  children: React.ReactNode;
  height: number;
  label: string;
  width: number;
}) {
  return (
    <svg
      aria-label={label}
      data-slot="class-figure"
      fill="none"
      fontSize={TEXT}
      role="img"
      stroke="currentColor"
      style={{ maxWidth: width }}
      viewBox={`0 0 ${width} ${height}`}
    >
      {children}
    </svg>
  );
}

function Word({
  anchor = "middle",
  children,
  isStrong = false,
  x,
  y,
}: {
  anchor?: "middle" | "start";
  children: React.ReactNode;
  isStrong?: boolean;
  x: number;
  y: number;
}) {
  return (
    <text
      fill="currentColor"
      fontWeight={isStrong ? WEIGHT.strong : WEIGHT.plain}
      stroke="none"
      textAnchor={anchor}
      x={x}
      y={y}
    >
      {children}
    </text>
  );
}

function GridMark({ icons, mark }: { icons: Icons; mark: Grid["marks"][number] }) {
  const icon = icons.find(({ look }) => look === mark.look);
  const at = { x: EDGE + mark.column * SQUARE, y: EDGE + mark.row * SQUARE };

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
function findNamePlace(line: Pick<Grid["lines"][number], "from" | "to">) {
  const isUpward = line.to.row <= line.from.row;
  const end = isUpward ? line.to : line.from;
  const start = isUpward ? line.from : line.to;
  const across = end.column - start.column;
  const down = end.row - start.row;
  const length = Math.hypot(across, down) || 1;

  return {
    x: EDGE + end.column * SQUARE + (across / length) * NAME_GAP,
    y: EDGE + end.row * SQUARE + (down / length) * NAME_GAP + TEXT / 3,
  };
}

function GridFigure({ figure, icons, label }: { figure: Grid; icons: Icons; label: string }) {
  const { columns, lines, marks, rows } = figure;
  const width = columns * SQUARE + EDGE * 2;
  const height = rows * SQUARE + EDGE * 2;
  const x = (column: number) => EDGE + column * SQUARE;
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
            <Word isStrong {...findNamePlace({ from, to })}>
              {name}
            </Word>
          )}
        </g>
      ))}
      {marks.map((mark) => (
        <GridMark icons={icons} key={`${mark.column}:${mark.row}`} mark={mark} />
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
  const room = strips.some((strip) => strip.label) ? STRIP.label : 0;
  const height = strips.length * (STRIP.height + STRIP.gap);

  return (
    <Drawing height={height} label={label} width={STRIP.width + room + 2}>
      <Hatch id={id} />
      {strips.map((strip, row) => {
        const top = row * (STRIP.height + STRIP.gap) + 1;
        const part = STRIP.width / strip.parts;

        return (
          <g key={`${strip.label}:${strip.parts}:${strip.shaded}`}>
            <Word anchor="start" x={0} y={top + STRIP.height / 2 + BASELINE}>
              {strip.label}
            </Word>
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
  const width = values.length * (BAR.width + BAR.gap) + BAR.gap;

  return (
    <Drawing height={BAR.height + NAMES_ROOM} label={label} width={width}>
      <Hatch id={id} />
      <Word anchor="start" x={0} y={TEXT}>
        {unit}
      </Word>
      {values.map((value, index) => {
        const tall = (value / most) * (BAR.height - BAR.room * 2);
        const left = BAR.gap / 2 + index * (BAR.width + BAR.gap);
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
            <Word x={middle} y={BAR.height + NAME_DROP}>
              {labels[index]}
            </Word>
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
