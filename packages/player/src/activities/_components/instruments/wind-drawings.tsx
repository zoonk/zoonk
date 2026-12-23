import {
  type InstrumentHole,
  type PositionOf,
} from "@zoonk/core/library/instruments/play-position-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { DARK_INK_CLASS, HINT_CLASS, HintBar, HintGlow, InstrumentDrawing } from "./drawing";
import { DRAWING_WIDTH } from "./drawing-size";

const LADDER = { gap: 30, height: 10, highest: 8, room: 60, short: 22, wide: 46 } as const;

/** Lips skip the seventh, which no instrument plays in tune. */
const LADDER_RUNGS = Array.from(
  { length: LADDER.highest },
  (_, index) => LADDER.highest - index,
).filter((rung) => rung !== 1 && rung !== LADDER.highest - 1);

/** How high the lips buzz: the same valves or slide give another note one rung up. */
function LipLadder({
  isHinted,
  partial,
  x,
  y,
}: {
  isHinted: boolean;
  partial: number;
  x: number;
  y: number;
}) {
  return LADDER_RUNGS.map((rung, index) => {
    const isPlayed = rung === partial;
    const width = isPlayed ? LADDER.wide : LADDER.short;

    const place = { height: LADDER.height, width, x: x - width / 2, y: y + index * LADDER.gap };

    return (
      <g className={isHinted && isPlayed ? DARK_INK_CLASS : undefined} key={rung}>
        {isHinted && isPlayed && <HintBar room={LADDER.height} {...place} />}
        <rect
          className={isPlayed ? "fill-foreground" : "fill-foreground/15"}
          rx={LADDER.height / 2}
          {...place}
        />
      </g>
    );
  });
}

const LADDER_X = DRAWING_WIDTH - LADDER.wide / 2;

const VALVE = {
  bodyHeight: 104,
  bodyTop: 96,
  bodyWidth: 60,
  capHeight: 44,
  capWidth: 76,
  down: 52,
  line: 3,
  up: 4,
} as const;

const VALVES_HEIGHT = 204;

export function ValvesDrawing({
  isHinted,
  position,
  valves,
}: {
  isHinted: boolean;
  position: PositionOf<"valves">;
  valves: number;
}) {
  const gap = (DRAWING_WIDTH - LADDER.room) / valves;

  return (
    <InstrumentDrawing height={VALVES_HEIGHT}>
      {Array.from({ length: valves }, (_, index) => {
        const valve = index + 1;
        const x = index * gap + gap / 2;
        const isDown = position.pressed.includes(valve);
        const top = isDown ? VALVE.down : VALVE.up;

        return (
          <g key={valve}>
            <rect
              className="stroke-foreground/25 fill-none"
              height={VALVE.bodyHeight}
              rx={10}
              strokeWidth={3}
              width={VALVE.bodyWidth}
              x={x - VALVE.bodyWidth / 2}
              y={VALVE.bodyTop}
            />
            {!isDown && (
              <line
                className="stroke-foreground/25"
                strokeWidth={8}
                x1={x}
                x2={x}
                y1={top + VALVE.capHeight}
                y2={VALVE.bodyTop}
              />
            )}
            {isHinted && isDown && (
              <HintBar
                height={VALVE.capHeight}
                width={VALVE.capWidth}
                x={x - VALVE.capWidth / 2}
                y={top}
              />
            )}
            <g className={isHinted && isDown ? DARK_INK_CLASS : undefined}>
              <rect
                className={isDown ? "fill-foreground" : "stroke-foreground/40 fill-none"}
                height={VALVE.capHeight - VALVE.line}
                rx={12}
                strokeWidth={3}
                width={VALVE.capWidth}
                x={x - VALVE.capWidth / 2}
                y={top + VALVE.line / 2}
              />
              <text
                fontSize={24}
                className={cn(
                  "font-semibold",
                  isDown ? "fill-background" : "fill-muted-foreground",
                )}
                dominantBaseline="central"
                textAnchor="middle"
                x={x}
                y={top + VALVE.capHeight / 2}
              >
                {valve}
              </text>
            </g>
          </g>
        );
      })}

      <LipLadder isHinted={isHinted} partial={position.partial} x={LADDER_X} y={22} />
    </InstrumentDrawing>
  );
}

const SLIDE = { bend: 34, bottom: 116, end: 276, mouth: 50, start: 98, top: 48 } as const;
const SLIDE_HEIGHT = 200;
const TICKS_Y = 172;
const PLACE_SIZE = { here: 21, other: 16 };
const PLACE_RADIUS = 19;
/** Less than elsewhere: the next place is close. */
const PLACE_ROOM = 9;

export function SlideDrawing({
  isHinted,
  position,
  positions,
}: {
  isHinted: boolean;
  position: PositionOf<"slide">;
  positions: number;
}) {
  const xOf = (place: number) =>
    SLIDE.start + ((place - 1) / (positions - 1)) * (SLIDE.end - SLIDE.start);

  const end = xOf(position.position);

  return (
    <InstrumentDrawing height={SLIDE_HEIGHT}>
      <path
        className="stroke-foreground/25 fill-none"
        d={`M0 ${SLIDE.top}H${SLIDE.mouth}M0 ${SLIDE.bottom}H${SLIDE.mouth}`}
        strokeWidth={16}
      />
      <path
        className="stroke-foreground fill-none transition-[d] motion-reduce:transition-none"
        d={`M20 ${SLIDE.top}H${end - SLIDE.bend}a${SLIDE.bend} ${SLIDE.bend} 0 0 1 0 ${SLIDE.bottom - SLIDE.top}H20`}
        strokeLinecap="round"
        strokeWidth={8}
      />

      {Array.from({ length: positions }, (_, index) => {
        const place = index + 1;
        const isHere = place === position.position;

        return (
          <g className={isHinted && isHere ? DARK_INK_CLASS : undefined} key={place}>
            {isHere && isHinted && (
              <HintGlow radius={PLACE_RADIUS} room={PLACE_ROOM} x={xOf(place)} y={TICKS_Y} />
            )}
            {isHere && (
              <circle className="fill-foreground" cx={xOf(place)} cy={TICKS_Y} r={PLACE_RADIUS} />
            )}
            <text
              className={
                isHere ? "fill-background font-semibold" : "fill-muted-foreground font-medium"
              }
              fontSize={isHere ? PLACE_SIZE.here : PLACE_SIZE.other}
              dominantBaseline="central"
              textAnchor="middle"
              x={xOf(place)}
              y={TICKS_Y}
            >
              {place}
            </text>
          </g>
        );
      })}

      <LipLadder isHinted={isHinted} partial={position.partial} x={LADDER_X} y={16} />
    </InstrumentDrawing>
  );
}

const HOLE = { inset: 0.42, key: { height: 0.52, width: 0.86 }, room: 0.8, tube: 0.72, unit: 40 };

/** The finger rolls down and leaves the first hole half open, which no key does. */
function HalfHole({ radius, x, y }: { radius: number; x: number; y: number }) {
  return (
    <path
      className="fill-foreground stroke-foreground"
      d={`M${x - radius} ${y}a${radius} ${radius} 0 0 0 ${radius * 2} 0z`}
      strokeWidth={3}
    />
  );
}

/** Drawn as it's held, mouthpiece up. */
export function HolesDrawing({
  holes,
  isHinted,
  position,
}: {
  holes: readonly InstrumentHole[];
  isHinted: boolean;
  position: PositionOf<"holes">;
}) {
  const wholeHoles = holes.filter((hole) => hole.shape !== "half");

  const closed = holes.filter((hole) => position.closed.includes(hole.id));
  const halfHoles = closed.filter((hole) => hole.shape === "half");

  const isTubeLit = isHinted && closed.length === 0;

  /** A half-closed hole is two holes in one place, and both sit on its light. */
  const inkAt = ({ x, y }: InstrumentHole) => {
    const isOnLight = isTubeLit
      ? Math.abs(x) < HOLE.tube
      : isHinted && closed.some((hole) => hole.x === x && hole.y === y);

    return isOnLight ? DARK_INK_CLASS : undefined;
  };

  const xs = holes.map((hole) => hole.x);
  const ys = holes.map((hole) => hole.y);
  const side = Math.max(...xs.map((x) => Math.abs(x)), HOLE.tube) + HOLE.room;
  const top = Math.min(...ys) - HOLE.room;
  const height = Math.max(...ys) + HOLE.room - top;
  const toX = (x: number) => (x + side) * HOLE.unit;
  const toY = (y: number) => (y - top) * HOLE.unit;

  return (
    <InstrumentDrawing height={height * HOLE.unit} width={side * 2 * HOLE.unit}>
      <rect
        className={isTubeLit ? HINT_CLASS : "fill-foreground/5"}
        height={height * HOLE.unit}
        rx={HOLE.tube * HOLE.unit}
        width={HOLE.tube * 2 * HOLE.unit}
        x={toX(-HOLE.tube)}
        y={0}
      />

      {isHinted &&
        closed.map((hole) => (
          <HintGlow key={hole.id} radius={HOLE.inset * HOLE.unit} x={toX(hole.x)} y={toY(hole.y)} />
        ))}

      {wholeHoles.map((hole) => {
        const style = cn(
          closed.includes(hole)
            ? "fill-foreground stroke-foreground"
            : "fill-background stroke-foreground/35",
          inkAt(hole),
        );

        return hole.shape === "hole" ? (
          <circle
            className={style}
            cx={toX(hole.x)}
            cy={toY(hole.y)}
            key={hole.id}
            r={HOLE.inset * HOLE.unit}
            strokeWidth={3}
          />
        ) : (
          <rect
            className={style}
            height={HOLE.key.height * HOLE.unit}
            key={hole.id}
            rx={(HOLE.key.height / 2) * HOLE.unit}
            strokeWidth={3}
            width={HOLE.key.width * HOLE.unit}
            x={toX(hole.x - HOLE.key.width / 2)}
            y={toY(hole.y - HOLE.key.height / 2)}
          />
        );
      })}

      {halfHoles.map((hole) => (
        <g className={inkAt(hole)} key={hole.id}>
          <HalfHole radius={HOLE.inset * HOLE.unit} x={toX(hole.x)} y={toY(hole.y)} />
        </g>
      ))}
    </InstrumentDrawing>
  );
}
