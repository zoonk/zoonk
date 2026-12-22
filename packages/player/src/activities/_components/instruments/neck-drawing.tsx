import { type PlayPosition } from "@zoonk/core/library/instruments/play-position-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { FingerMark, HintRing, InstrumentDrawing } from "./drawing";
import { type NeckLayout, type Press, layoutNeck, pressesOf } from "./neck-layout";

const BOARD_LINE = "stroke-foreground/15";
const NUT = { edge: 3, open: 7 };
const GUIDE = { fret: 3, tape: 4 };
const OPEN = { chord: { radius: 11, width: 3 }, lone: { radius: 15, width: 6 } };
const CROSS = 6;
const BARRE_WIDTH = 38;
const LABEL_SIZE = 16;
const THICKEST = { midi: 28, width: 4.5 };
const THINNEST = { midi: 76, width: 1.25 };

/** Low strings are the thick ones, which says which way round the neck is drawn. */
function thickness(midi: number): number {
  const share = (THINNEST.midi - midi) / (THINNEST.midi - THICKEST.midi);
  return THINNEST.width + Math.max(0, Math.min(1, share)) * (THICKEST.width - THINNEST.width);
}

function Board({ layout }: { layout: NeckLayout }) {
  const { bottom, firstFret, guides, hasFrets, nutX, top } = layout;
  const isAtNut = firstFret === 1;

  return (
    <>
      {guides.map((x) => (
        <line
          className={BOARD_LINE}
          key={x}
          strokeDasharray={hasFrets ? undefined : "1 9"}
          strokeLinecap={hasFrets ? undefined : "round"}
          strokeWidth={hasFrets ? GUIDE.fret : GUIDE.tape}
          x1={x}
          x2={x}
          y1={top}
          y2={bottom}
        />
      ))}
      <line
        className={isAtNut ? "stroke-foreground/70" : BOARD_LINE}
        strokeLinecap="square"
        strokeWidth={isAtNut ? NUT.open : NUT.edge}
        x1={nutX}
        x2={nutX}
        y1={top}
        y2={bottom}
      />
      {!isAtNut && (
        <text
          className="fill-muted-foreground font-medium"
          fontSize={LABEL_SIZE}
          textAnchor="middle"
          x={layout.xOf(firstFret)}
          y={layout.height - CROSS}
        >
          {firstFret}
        </text>
      )}
    </>
  );
}

/** What the string does at the nut: rings open, or isn't played. */
function OpenMark({
  isChord,
  isHinted,
  press,
  x,
  y,
}: {
  isChord: boolean;
  isHinted: boolean;
  press: Press | null;
  x: number;
  y: number;
}) {
  if (press?.fret === 0) {
    const { radius, width } = isChord ? OPEN.chord : OPEN.lone;

    return (
      <>
        <circle
          className="stroke-foreground fill-none"
          cx={x}
          cy={y}
          r={radius}
          strokeWidth={width}
        />
        {isHinted && <HintRing radius={radius} x={x} y={y} />}
      </>
    );
  }

  return !press && isChord ? (
    <path
      className="stroke-muted-foreground"
      d={`M${x - CROSS} ${y - CROSS}l${CROSS * 2} ${CROSS * 2}m0 ${-CROSS * 2}l${-CROSS * 2} ${CROSS * 2}`}
      strokeLinecap="round"
      strokeWidth={3}
    />
  ) : null;
}

type Barre = { finger: number; fret: number; high: number; low: number };

function findBarres(presses: readonly (Press | null)[]): Barre[] {
  const fingers = new Set(presses.flatMap((press) => press?.finger ?? []));

  return [...fingers].flatMap((finger) => {
    const under = presses.flatMap((press, string) => (press?.finger === finger ? [string] : []));
    const fret = presses.find((press) => press?.finger === finger)?.fret ?? 0;

    return under.length > 1
      ? [{ finger, fret, high: Math.max(...under), low: Math.min(...under) }]
      : [];
  });
}

/** One finger across several strings. */
function BarreMark({ barre, layout }: { barre: Barre; layout: NeckLayout }) {
  const x = layout.xOf(barre.fret);
  const low = layout.yOf(barre.low);
  const high = layout.yOf(barre.high);

  return (
    <>
      <line
        className="stroke-foreground"
        strokeLinecap="round"
        strokeWidth={BARRE_WIDTH}
        x1={x}
        x2={x}
        y1={low}
        y2={high}
      />
      <FingerMark finger={barre.finger} x={x} y={(low + high) / 2} />
    </>
  );
}

export function NeckDrawing({
  hasFrets,
  hint,
  isFlipped,
  names,
  openMidis,
  position,
  positions,
}: {
  hasFrets: boolean;
  /** The sound help points at. */
  hint: number | null;
  isFlipped: boolean;
  names: readonly string[];
  openMidis: readonly number[];
  position: PlayPosition;
  /** Everything the part plays. */
  positions: readonly PlayPosition[];
}) {
  const layout = layoutNeck({ hasFrets, isFlipped, positions, strings: names.length });
  const presses = pressesOf(position, names.length);
  const isChord = presses.filter(Boolean).length > 1;
  const barres = findBarres(presses);

  return (
    <InstrumentDrawing height={layout.height}>
      <Board layout={layout} />

      {names.map((name, string) => {
        const press = presses[string] ?? null;
        const y = layout.yOf(string);

        return (
          // oxlint-disable-next-line react/no-array-index-key -- A string is its place on the neck; two can share a name.
          <g key={string}>
            <line
              className={press && !isChord ? "stroke-foreground" : "stroke-muted-foreground/60"}
              strokeWidth={thickness(openMidis[string] ?? 0)}
              x1={layout.nutX}
              x2={layout.endX}
              y1={y}
              y2={y}
            />
            <text
              className={cn("font-medium", press ? "fill-foreground" : "fill-muted-foreground")}
              dominantBaseline="central"
              fontSize={LABEL_SIZE}
              textAnchor="middle"
              x={layout.labelX}
              y={y}
            >
              {name}
            </text>
            <OpenMark
              isChord={isChord}
              isHinted={hint !== null && press?.midi === hint}
              press={press}
              x={layout.openX}
              y={y}
            />
          </g>
        );
      })}

      {barres.map((barre) => (
        <BarreMark barre={barre} key={barre.finger} layout={layout} />
      ))}

      {presses.map((press, string) =>
        press && press.fret > 0 && !barres.some(({ finger }) => finger === press.finger) ? (
          <FingerMark
            finger={press.finger}
            isHinted={press.midi === hint}
            // oxlint-disable-next-line react/no-array-index-key -- A string is its place on the neck.
            key={string}
            x={layout.xOf(press.fret)}
            y={layout.yOf(string)}
          />
        ) : null,
      )}
    </InstrumentDrawing>
  );
}
