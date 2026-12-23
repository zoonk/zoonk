import { type PlayPosition } from "@zoonk/core/library/instruments/play-position-contract";
import { cn } from "@zoonk/ui/lib/utils";
import {
  DARK_INK_CLASS,
  FingerMark,
  HINT_CLASS,
  HintBar,
  HintGlow,
  InstrumentDrawing,
} from "./drawing";
import { type NeckLayout, type Press, layoutNeck, pressesOf } from "./neck-layout";
import { stringWidths } from "./string-widths";

const BOARD_LINE = "stroke-foreground/15";
const NUT = { edge: 3, open: 7 };
const GUIDE = { fret: 3, tape: 4 };
const OPEN = { chord: { radius: 11, width: 3 }, lone: { radius: 15, width: 6 } };
const CROSS = 6;
const BARRE_WIDTH = 38;
const LABEL_SIZE = 16;
const HINT_ROOM = 7;
/** Stops short of the string's name. */
const OPEN_HINT_RADIUS = 25;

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
  press,
  x,
  y,
}: {
  isChord: boolean;
  press: Press | null;
  x: number;
  y: number;
}) {
  if (press?.fret === 0) {
    const { radius, width } = isChord ? OPEN.chord : OPEN.lone;

    return (
      <circle
        className="stroke-foreground fill-none"
        cx={x}
        cy={y}
        r={radius}
        strokeWidth={width}
      />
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

/**
 * What help lights up, under the strings and marks: each place to press or leave open, a barre
 * whole, and for a lone note its string too.
 */
function NeckHint({
  barres,
  isBarreHinted,
  isChord,
  isHinted,
  layout,
  presses,
  widths,
}: {
  barres: readonly Barre[];
  isBarreHinted: (barre: Barre) => boolean;
  isChord: boolean;
  isHinted: (midi: number) => boolean;
  layout: NeckLayout;
  presses: readonly (Press | null)[];
  widths: readonly number[];
}) {
  return (
    <>
      {presses.map((press, string) => {
        if (!press || !isHinted(press.midi)) {
          return null;
        }

        const y = layout.yOf(string);
        const height = (widths[string] ?? 0) + HINT_ROOM * 2;
        const isUnderBarre = barres.some(({ finger }) => finger === press.finger);

        return (
          // oxlint-disable-next-line react/no-array-index-key -- A string is its place on the neck.
          <g key={string}>
            {!isChord && (
              <rect
                className={HINT_CLASS}
                height={height}
                width={Math.abs(layout.endX - layout.nutX)}
                x={Math.min(layout.nutX, layout.endX)}
                y={y - height / 2}
              />
            )}
            {press.fret === 0 && (
              <circle className={HINT_CLASS} cx={layout.openX} cy={y} r={OPEN_HINT_RADIUS} />
            )}
            {press.fret > 0 && !isUnderBarre && <HintGlow x={layout.xOf(press.fret)} y={y} />}
          </g>
        );
      })}

      {barres
        .filter((barre) => isBarreHinted(barre))
        .map(({ finger, fret, high, low }) => (
          <HintBar
            height={layout.yOf(low) - layout.yOf(high) + BARRE_WIDTH}
            key={finger}
            width={BARRE_WIDTH}
            x={layout.xOf(fret) - BARRE_WIDTH / 2}
            y={layout.yOf(high) - BARRE_WIDTH / 2}
          />
        ))}
    </>
  );
}

export function NeckDrawing({
  hasFrets,
  isFlipped,
  isHinted,
  names,
  openMidis,
  position,
  positions,
}: {
  hasFrets: boolean;
  isFlipped: boolean;
  /** Whether help lights up the place that makes this sound. */
  isHinted: (midi: number) => boolean;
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
  const widths = stringWidths(openMidis);

  const isBarreHinted = ({ finger }: Barre) =>
    presses.some((press) => press?.finger === finger && isHinted(press.midi));

  return (
    <InstrumentDrawing height={layout.height}>
      <Board layout={layout} />
      <NeckHint
        barres={barres}
        isBarreHinted={isBarreHinted}
        isChord={isChord}
        isHinted={isHinted}
        layout={layout}
        presses={presses}
        widths={widths}
      />

      {names.map((name, string) => {
        const press = presses[string] ?? null;
        const y = layout.yOf(string);
        const ink = press && isHinted(press.midi) ? DARK_INK_CLASS : undefined;

        return (
          // oxlint-disable-next-line react/no-array-index-key -- A string is its place on the neck; two can share a name.
          <g key={string}>
            <line
              className={cn(
                press && !isChord ? "stroke-foreground" : "stroke-muted-foreground/60",
                ink,
              )}
              strokeWidth={widths[string]}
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
            <g className={ink}>
              <OpenMark isChord={isChord} press={press} x={layout.openX} y={y} />
            </g>
          </g>
        );
      })}

      {barres.map((barre) => (
        <g className={isBarreHinted(barre) ? DARK_INK_CLASS : undefined} key={barre.finger}>
          <BarreMark barre={barre} layout={layout} />
        </g>
      ))}

      {presses.map((press, string) =>
        press && press.fret > 0 && !barres.some(({ finger }) => finger === press.finger) ? (
          // oxlint-disable-next-line react/no-array-index-key -- A string is its place on the neck.
          <g className={isHinted(press.midi) ? DARK_INK_CLASS : undefined} key={string}>
            <FingerMark finger={press.finger} x={layout.xOf(press.fret)} y={layout.yOf(string)} />
          </g>
        ) : null,
      )}
    </InstrumentDrawing>
  );
}
