/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { type Mark, phone } from "../../../full-circle/phone.mts";
import { photo, windowLight } from "../../../full-circle/table.mts";
import { type Cut, type Moment, type Shot } from "../../../stage.mts";
import circles from "../circles.json" with { type: "json" };
import { type Word } from "../words.mts";
import { say, seconds, shade } from "./scene.mts";

const marks: Record<string, Mark> = circles;

const fileOf = (screen: string, cut: Cut) =>
  screen.startsWith("goal-") ? screen : `${screen}-${cut}`;

type Rest = { scale: number; x?: number; y?: number };

type Ring = { at: number; radius?: number; x?: number; y?: number };

type Scene = {
  arrive?: readonly (readonly [number, number, number])[];
  beats: number;
  name: string;
  pull?: readonly [number, number];
  rest?: Partial<Record<Cut, Rest>>;
  rings?: readonly Ring[];
  screens: readonly (readonly [number, string])[];
  table: "gingham" | "green" | "navy" | "rust" | "walnut";
  word: Word;
  wordFoot?: number;
  wordAt?: number;
};

const RING = 1.1;

const REST: Record<Cut, Rest> = {
  tall: { scale: 2.4, x: 108, y: 690 },
  wide: { scale: 2.5, x: 930, y: 72 },
};

export const app = ({
  arrive = [],
  beats,
  name,
  pull,
  rest,
  rings = [],
  screens,
  table,
  word,
  wordAt,
  wordFoot,
}: Scene): Shot => ({
  beats,
  draw: (now: Moment) => {
    const cut = now.pick<Cut>("wide", "tall");
    const shown = screens.findLast(([at]) => now.beat >= at - 1e-6)?.[1] ?? "";
    const mark = marks[`${now.lang}/${shown}-${cut}`];
    const { scale, x, y } = rest?.[cut] ?? REST[cut];

    return {
      layers: [
        photo(now, table),
        ...windowLight(now, seconds(now.beat), { open: true, strength: 0.85 }),
        ...(table === "gingham"
          ? shade(now, word, { at: wordAt, foot: wordFoot, on: "cloth" })
          : []),
        phone(now, {
          blank: arrive.flatMap(([top, bottom, at]) =>
            now.beat < at ? [[top, bottom] as const] : [],
          ),
          mark,
          pull,
          pulses: mark
            ? rings.map(({ at, radius = mark.radius, x: across = 0, y: down = 0 }) => ({
                at: (now.beat - at) / RING,
                radius,
                x: mark.x + across,
                y: mark.y + down,
              }))
            : [],
          rest: x === undefined || y === undefined ? undefined : { x, y },
          scale,
          screen: fileOf(shown, cut),
        }),
        ...say(now, word, { at: wordAt, foot: wordFoot }),
      ],
    };
  },
  name,
});
