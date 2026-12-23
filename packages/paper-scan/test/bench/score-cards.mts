import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CARD_ANSWERS } from "@zoonk/paper-scan/draw-card";
import { type SeenCard, readCards } from "@zoonk/paper-scan/read-cards";
import { type TrackedCard, trackCards } from "@zoonk/paper-scan/track-cards";
import { type Point } from "../../src/_utils/image.ts";
import { FRAME, type Faults, PHOTO, photograph, planFaults, toPicture } from "./camera.mts";
import { seededRandom } from "./random.mts";

type TrueCard = {
  answer: number;
  corners: [number, number][];
  distance: number;
  number: number;
  /** Share of the mark that no other person hides, and that no hand hides at all. */
  seen: [number, number];
};

type Room = { frames: TrueCard[][] };

export type CardScore = {
  /** By meters from the camera, cards a person in the camera's place could see. */
  byDistance: Record<string, { read: number; seen: number }>;
  milliseconds: number[];
  wrong: string[];
};

const FRAME_MS = 200;
const HIDDEN = 0.97;

/** Every card in one still. `farther` shows the room in fewer pixels, as if from farther away. */
export async function scoreStill({
  farther = 1,
  folder,
  seed,
  shot,
}: {
  farther?: number;
  folder: string;
  seed: number;
  shot: "photo" | "video";
}): Promise<CardScore | null> {
  const room = readRoom(folder, seed);

  if (!room) {
    return null;
  }

  const size = shot === "photo" ? PHOTO : FRAME;
  const random = seededRandom(seed * 31 + (shot === "photo" ? 7 : 0));
  const faults = planFaults(random, size);
  const picture = join(folder, `${nameOf(seed)}-00.jpg`);
  const { image } = await photograph({ crop: farther, faults, picture, random, size });
  const start = performance.now();
  const seen = readCards(image);
  const milliseconds = performance.now() - start;
  const score: CardScore = { byDistance: {}, milliseconds: [milliseconds], wrong: [] };
  const cards = room.frames[0]!;

  for (const card of cards) {
    if (isInView({ card, farther, faults, scene: PHOTO, size })) {
      count({
        distance: card.distance * farther,
        isRead: seen.some((other) => isRight(card, other)),
        score,
      });
    }
  }

  score.wrong = seen.flatMap((card) => {
    const real = cards.find((other) => other.number === card.number);

    return card.answer && !(real && isRight(real, card))
      ? [`${nameOf(seed)} ${shot}: read ${card.number} ${card.answer}, ${card.sureness.toFixed(2)}`]
      : [];
  });

  return score;
}

/** Five seconds of one room at five frames a second, answers counted once they're steady. */
export async function scoreLook({
  folder,
  seed,
}: {
  folder: string;
  seed: number;
}): Promise<CardScore | null> {
  const room = readRoom(folder, seed);

  if (!room) {
    return null;
  }

  const random = seededRandom(seed * 13);
  const always = planFaults(random, FRAME);
  const score: CardScore = { byDistance: {}, milliseconds: [], wrong: [] };
  const inView = new Map<number, number>();
  let tracked: TrackedCard[] = [];

  for (const [index, cards] of room.frames.entries()) {
    const { shake } = planFaults(random, FRAME);
    const faults = { ...always, lens: always.lens * random.between(0.9, 1.2), shake };
    const picture = join(folder, `${nameOf(seed)}-${String(index).padStart(2, "0")}.jpg`);
    // eslint-disable-next-line no-await-in-loop -- Each frame continues the one before.
    const { image } = await photograph({ faults, picture, random, size: FRAME });
    const start = performance.now();
    const seen = readCards(image);
    score.milliseconds.push(performance.now() - start);
    tracked = trackCards({ at: index * FRAME_MS, cards: seen, tracked });

    for (const card of cards) {
      if (isInView({ card, faults, scene: { height: 1800, width: 2400 }, size: FRAME })) {
        inView.set(card.number, (inView.get(card.number) ?? 0) + 1);
      }
    }
  }

  const cards = room.frames[0]!;
  const answers = new Map(tracked.map(({ answer, number }) => [number, answer]));

  for (const card of cards) {
    if ((inView.get(card.number) ?? 0) > room.frames.length / 2) {
      const isRead = answers.get(card.number) === CARD_ANSWERS[card.answer];
      count({ distance: card.distance, isRead, score });
    }
  }

  score.wrong = [...answers].flatMap(([number, answer]) => {
    const real = cards.find((card) => card.number === number);

    return answer && (!real || CARD_ANSWERS[real.answer] !== answer)
      ? [`${nameOf(seed)}: kept ${number} ${answer}`]
      : [];
  });

  return score;
}

function nameOf(seed: number) {
  return `room-${String(seed).padStart(4, "0")}`;
}

function readRoom(folder: string, seed: number): Room | null {
  const path = join(folder, `${nameOf(seed)}.json`);

  // eslint-disable-next-line typescript/no-unsafe-return -- room.py writes it beside the picture.
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

function isRight(real: TrueCard, seen: SeenCard) {
  return seen.number === real.number && seen.answer === CARD_ANSWERS[real.answer];
}

function isInView({
  card,
  farther,
  faults,
  scene,
  size,
}: {
  card: TrueCard;
  farther?: number;
  faults: Faults;
  scene: { height: number; width: number };
  size: { height: number; width: number };
}) {
  const places = card.corners.map((point) =>
    toPicture({ crop: farther, faults, point, scene, size }),
  );

  const isInside = ({ x, y }: Point) => x > 2 && y > 2 && x < size.width - 3 && y < size.height - 3;

  return card.seen[0] >= HIDDEN && places.every((place) => isInside(place));
}

function count({
  distance,
  isRead,
  score,
}: {
  distance: number;
  isRead: boolean;
  score: CardScore;
}) {
  const key = `${Math.round(distance)} m`;
  const { read, seen } = score.byDistance[key] ?? { read: 0, seen: 0 };
  score.byDistance[key] = { read: read + Number(isRead), seen: seen + 1 };
}
