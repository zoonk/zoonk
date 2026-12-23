import { type Answer } from "./draw-card.ts";
import { type SeenCard } from "./read-cards.ts";

type Sighting = { answer: Answer; at: number };

export type TrackedCard = {
  /** Null until it's steady. It stays through a turn or a hidden card, until another is steady. */
  answer: Answer | null;
  number: number;
  sightings: Sighting[];
};

const WINDOW_MS = 1500;
const STEADY_SIGHTINGS = 3;

/**
 * Adds one frame to what's known. An answer counts after three frames agree and none in the last
 * second and a half says otherwise, so a card on its way past B never answers B.
 */
export function trackCards({
  at,
  cards,
  tracked,
}: {
  /** When the frame was taken, in milliseconds. */
  at: number;
  cards: readonly SeenCard[];
  tracked: readonly TrackedCard[];
}): TrackedCard[] {
  const numbers = new Set([...tracked, ...cards].map((card) => card.number));

  return [...numbers].map((number) => {
    const before = tracked.find((card) => card.number === number);
    const seen = answerInFrame(cards.filter((card) => card.number === number));

    const sightings = [
      ...(before?.sightings ?? []).filter((sighting) => at - sighting.at <= WINDOW_MS),
      ...(seen ? [{ answer: seen, at }] : []),
    ];

    return { answer: steadyAnswer(sightings) ?? before?.answer ?? null, number, sightings };
  });
}

/** Two cards with one number and different answers say nothing. */
function answerInFrame(cards: SeenCard[]) {
  const answers = new Set(cards.map((card) => card.answer));
  const [answer] = answers;

  return answers.size === 1 && answer ? answer : null;
}

function steadyAnswer(sightings: Sighting[]) {
  const [first] = sightings;

  if (!first || sightings.length < STEADY_SIGHTINGS) {
    return null;
  }

  return sightings.every((sighting) => sighting.answer === first.answer) ? first.answer : null;
}
