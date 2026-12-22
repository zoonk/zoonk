/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
/** The app, on a phone lying in the same sun, opening on whichever of its circles matches the last. */
import { type Mark, phone } from "../../../full-circle/phone.mts";
import { photo, windowLight } from "../../../full-circle/table.mts";
import { type Cut, type Moment, type Shot } from "../../../stage.mts";
import circles from "../circles.json" with { type: "json" };
import { type Word } from "../words.mts";
import { say, seconds, shade } from "./scene.mts";

const marks: Record<string, Mark> = circles;

/** The goal box is one capture for both cuts, since it fills the phone the same way in each. */
const fileOf = (screen: string, cut: Cut) =>
  screen.startsWith("goal-") ? screen : `${screen}-${cut}`;

/** Where the phone's screen comes to rest, and how large. */
type Rest = { scale: number; x?: number; y?: number };

/** A circle that rings on the screen, by its distance from the one the shot opened on. */
type Ring = { at: number; radius?: number; x?: number; y?: number };

type Scene = {
  /** Parts of the screen that arrive later: from one height to another, until a beat. */
  arrive?: readonly (readonly [number, number, number])[];
  beats: number;
  name: string;
  pull?: readonly [number, number];
  rest?: Partial<Record<Cut, Rest>>;
  rings?: readonly Ring[];
  /** The screens it goes through, each from its beat. The first is the one it opens on. */
  screens: readonly (readonly [number, string])[];
  table: "gingham" | "green" | "navy" | "rust" | "walnut";
  word: Word;
  /** Lower on the vertical cut, when the phone lies lower. */
  wordFoot?: number;
  /** The beat the words land on. */
  wordAt?: number;
};

/** How many beats a ring takes to spread and fade. */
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
