import { type Work, type WorkAnswer } from "@zoonk/db";

const MOST_STUCK = 3;
const FEWEST_STUCK = 2;

type Tried = Pick<Work, "personId" | "try"> & {
  answers: readonly Pick<WorkAnswer, "questionKey" | "verdict">[];
};

/** The questions most students got wrong the first time, and who. */
export function findStuck({
  texts,
  works,
}: {
  /** What each question said. */
  texts: ReadonlyMap<string, string>;
  works: readonly Tried[];
}): { id: string; personIds: string[]; text: string }[] {
  const missed = Map.groupBy(
    works.flatMap(({ answers, personId, try: nth }) =>
      nth === 1
        ? answers.flatMap(({ questionKey, verdict }) =>
            verdict === "wrong" ? [{ personId, questionKey }] : [],
          )
        : [],
    ),
    ({ questionKey }) => questionKey,
  );

  return [...missed]
    .filter(([key, who]) => who.length >= FEWEST_STUCK && texts.has(key))
    .toSorted(([, a], [, b]) => b.length - a.length)
    .slice(0, MOST_STUCK)
    .map(([key, who]) => ({
      id: key,
      personIds: who.map(({ personId }) => personId),
      text: texts.get(key) ?? "",
    }));
}
