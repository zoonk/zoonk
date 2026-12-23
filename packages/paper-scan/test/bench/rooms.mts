import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CARD_COUNT, drawCard } from "@zoonk/paper-scan/draw-card";
import sharp from "sharp";
import { runBlender } from "./blender.mts";
import { makePosters } from "./posters.mts";
import { type Random, seededRandom } from "./random.mts";
import { toSvg } from "./to-svg.mts";

const CARD_PIXELS = 2048;

/** Students a camera at the front can see, row by row. */
const ROWS = [
  { count: 3, distance: 2, width: 1.5 },
  { count: 5, distance: 3.2, width: 3.1 },
  { count: 6, distance: 4.4, width: 4.6 },
  { count: 7, distance: 5.6, width: 6 },
  { count: 7, distance: 6.8, width: 7 },
  { count: 7, distance: 8, width: 7.6 },
];

export type RoomOptions = {
  cardSide: number;
  /** Frames of one five-second look. One for a still. */
  frames: number;
  out: string;
  seeds: number[];
  width: number;
  withCards: boolean;
};

export async function renderRooms({ cardSide, frames, out, seeds, width, withCards }: RoomOptions) {
  const textures = join(out, "textures");
  mkdirSync(textures, { recursive: true });
  const posters = await makePosters(textures);

  await Promise.all(
    Array.from({ length: CARD_COUNT }, (_, i) => {
      const look = { paper: "#ececec", pixelsPerMm: CARD_PIXELS / cardSide };

      return sharp(Buffer.from(toSvg(drawCard({ number: i + 1, side: cardSide }), look)))
        .png()
        .toFile(join(textures, `card-${i + 1}.png`));
    }),
  );

  const shots = seeds
    .filter((seed) => !existsSync(join(out, `${nameOf(seed)}.json`)))
    .map((seed) => planShot({ frames, seed, withCards }));

  const workers = Math.min(2, shots.length);

  await Promise.all(
    Array.from({ length: workers }, (_, worker) => {
      const plan = join(out, `plan-${seeds[0]}-${worker}.json`);

      writeFileSync(
        plan,
        JSON.stringify({
          cardSide,
          fieldOfView: 67,
          height: (width * 3) / 4,
          out,
          posters,
          samples: 12,
          shots: shots.filter((_shot, i) => i % workers === worker),
          textures,
          width,
        }),
      );

      return runBlender({ plan, script: "room.py" });
    }),
  );
}

function nameOf(seed: number) {
  return `room-${String(seed).padStart(4, "0")}`;
}

function planShot({
  frames,
  seed,
  withCards,
}: {
  frames: number;
  seed: number;
  withCards: boolean;
}) {
  const random = seededRandom(seed);
  const cards = withCards ? planCards(random) : [];

  return {
    cards,
    frames: planFrames({ count: frames, random, students: cards.length }),
    name: nameOf(seed),
    room: {
      books: withCards ? 1 : 4,
      day: random.chance(0.6) ? random.between(0.5, 3) : 0,
      fill: random.between(0.3, 1.2),
      lamps: random.between(0.35, 1.2),
      posters: withCards ? 4 : 14,
      projector: random.chance(0.35) ? random.between(0.4, 1.2) : 0,
      window: random.chance(0.4) ? "back" : "side",
    },
    seed,
  };
}

function planCards(random: Random) {
  const numbers = Array.from({ length: CARD_COUNT }, (_, i) => i + 1)
    .map((number) => ({ number, order: random.between(0, 1) }))
    .toSorted((a, b) => a.order - b.order);

  return ROWS.flatMap(({ count, distance, width }) =>
    Array.from({ length: count }, (_, i) => ({
      distance,
      x: ((i + 0.5) / count - 0.5) * width + random.between(-0.12, 0.12),
    })),
  ).map(({ distance, x }, i) => ({
    answer: Math.floor(random.between(0, 4)),
    bend: random.between(-0.03, 0.05),
    gloss: random.chance(0.2) ? random.between(0.15, 0.3) : random.between(0.6, 0.95),
    number: numbers[i]!.number,
    pitch: (random.normal() * 12 * Math.PI) / 180,
    roll: (random.normal() * 9 * Math.PI) / 180,
    shirt: random.chance(0.3) ? random.pick(["checker.png", "stripes.png", "plaid.png"]) : null,
    skin: Math.floor(random.between(0, 5)),
    thumbs: planThumbs(random),
    x,
    y: distance,
    yaw: Math.atan2(-x, distance) * 0.5 + (random.normal() * 14 * Math.PI) / 180,
    z: random.between(1.12, 1.32) + 0.045 * distance,
  }));
}

/** Hands at the sides or below, one or two. Most stay on the margin and some cover the frame. */
function planThumbs(random: Random) {
  const reach = () => (random.chance(0.75) ? random.between(8, 20) : random.between(20, 42));

  if (random.chance(0.55)) {
    return [
      { along: random.between(-0.4, 0.2), reach: reach(), side: 0 },
      { along: random.between(-0.4, 0.2), reach: reach(), side: 2 },
    ];
  }

  if (random.chance(0.5)) {
    return [
      { along: random.between(-0.42, -0.2), reach: reach(), side: 1 },
      { along: random.between(0.2, 0.42), reach: reach(), side: 1 },
    ];
  }

  return [{ along: random.between(-0.3, 0.3), reach: reach(), side: 1 }];
}

function planFrames({
  count,
  random,
  students,
}: {
  count: number;
  random: Random;
  students: number;
}) {
  const degree = Math.PI / 180;
  const x = random.between(-0.4, 0.4);
  const height = random.between(1.55, 1.8);

  return Array.from({ length: count }, (_, i) => ({
    at: [x + random.normal() * 0.01, 0, height + random.normal() * 0.01],
    moves:
      i === 0
        ? null
        : Array.from({ length: students }, () => ({ yaw: random.normal() * 2.5 * degree })),
    pitch: (-4.5 + random.normal() * 0.7) * degree,
    roll: random.normal() * 2 * degree,
    yaw: random.normal() * 1.2 * degree,
  }));
}
