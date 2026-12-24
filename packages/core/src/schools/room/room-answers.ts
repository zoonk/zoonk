/** The four sides of a card, in the order its letters go. */
export const CARD_LETTERS = ["A", "B", "C", "D"] as const;

export type CardLetter = (typeof CARD_LETTERS)[number];

/** The most a check asks: a few minutes of a class. */
export const CHECK_LENGTH = 5;
export const RACE_LENGTH = 8;

export const MOST_TEAMS = 4;
export const FEWEST_TEAMS = 2;

const GOES_HARDER = 0.7;
const GOES_EASIER = 0.4;

type Level = { id: string; level: number };

/**
 * The next question of a race, by a rule anyone can read. When most of the room got the last one the next is
 * a step harder, when few did it's a step easier, and otherwise it stays. The closest one left is asked.
 */
export function pickNextInRace<Question extends Level>({
  asked,
  questions,
  share,
}: {
  asked: readonly string[];
  questions: readonly Question[];
  /** Of the room that got the last one. Null before the first, which is an easy one. */
  share: number | null;
}): Question | null {
  const left = questions.filter(({ id }) => !asked.includes(id));
  const last = questions.find(({ id }) => id === asked.at(-1));

  if (!last || share === null) {
    return left.toSorted((a, b) => a.level - b.level)[0] ?? null;
  }

  const step = Number(share >= GOES_HARDER) - Number(share < GOES_EASIER);
  const wanted = last.level + step;

  return (
    left.toSorted(
      (a, b) =>
        Math.abs(a.level - wanted) - Math.abs(b.level - wanted) || (b.level - a.level) * step,
    )[0] ?? null
  );
}

/** How far a team moves for one question: the part of it that got it, of those who answered. */
export function getTeamStep(answers: readonly { isRight: boolean }[]): number {
  return answers.length === 0
    ? 0
    : answers.filter(({ isRight }) => isRight).length / answers.length;
}
