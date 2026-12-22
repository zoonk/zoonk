/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
/** The app, on a phone lying in the same sun, opening on whichever of its circles matches the last. */
import { type Mark, type Pulse, phone } from "../../../full-circle/phone.mts";
import { photo, sunlight } from "../../../full-circle/table.mts";
import { type Moment, type Shot } from "../../../stage.mts";
import circles from "../circles.json" with { type: "json" };
import { type Word } from "../words.mts";
import { say, seconds } from "./scene.mts";

const marks: Record<string, Mark> = circles;

type Spot = { x: number; y: number };

type Scene = {
  /** Parts of the screen that arrive later: from one height to another, until a beat. */
  arrive?: readonly (readonly [number, number, number])[];
  beats: number;
  name: string;
  /** Circles that ring: when, and where on the screen. */
  pulses?: readonly Pulse[];
  pull?: readonly [number, number];
  /** Where the phone comes to rest on the wide cut. Without it, the circle never moves. */
  rest?: Spot;
  /** The screens it goes through, each from its beat. The first is the one it opens on. */
  screens: readonly (readonly [number, string])[];
  table: "red" | "wood";
  word: Word;
  /** The beat the words land on. */
  wordAt?: number;
};

/** How many beats a ring takes to spread and fade. */
const RING = 1.1;
const SUN = 0.42;
const TALL: Spot = { x: 126, y: 690 };

export const app = ({
  arrive = [],
  beats,
  name,
  pulses,
  pull,
  rest,
  screens,
  table,
  word,
  wordAt,
}: Scene): Shot => ({
  beats,
  draw: (now: Moment) => {
    const screen = screens.findLast(([at]) => now.beat >= at - 1e-6)?.[1] ?? "";

    return {
      layers: [
        photo(now, table),
        phone(now, {
          blank: arrive.flatMap(([top, bottom, at]) =>
            now.beat < at ? [[top, bottom] as const] : [],
          ),
          mark: marks[`${now.lang}/${screen}`],
          pull,
          pulses: pulses?.map((pulse) => ({ ...pulse, at: (now.beat - pulse.at) / RING })),
          rest: rest && now.pick(rest, TALL),
          scale: rest ? now.pick(2.45, 2.3) : undefined,
          screen,
        }),
        ...sunlight(now, seconds(now.beat), { aside: true, strength: SUN }),
        ...say(now, word, { at: wordAt }),
      ],
    };
  },
  name,
});

export const RIGHT: Spot = { x: 940, y: 84 };
