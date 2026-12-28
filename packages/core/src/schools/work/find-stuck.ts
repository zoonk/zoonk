import { type Work, type WorkAnswer } from "@zoonk/db";
import { readSavedAnswer } from "./saved-answer";

const MOST_STUCK = 3;
const FEWEST_STUCK = 2;

type Tried = Pick<Work, "personId" | "try"> & {
  answers: readonly Pick<WorkAnswer, "answer" | "questionKey" | "verdict">[];
};

type Missed = { personId: string; picked: string | null };

/** What several said is what the class misunderstood, so it comes first. */
function groupBySaid(missed: readonly Missed[]) {
  return [...Map.groupBy(missed, ({ picked }) => picked)]
    .map(([text, who]) => ({ personIds: who.map(({ personId }) => personId), text }))
    .toSorted((a, b) => b.personIds.length - a.personIds.length);
}

/** The questions most students got wrong the first time, what they said, and who. */
export function findStuck({
  texts,
  works,
}: {
  /** What each question said. */
  texts: ReadonlyMap<string, string>;
  works: readonly Tried[];
}): { id: string; said: { personIds: string[]; text: string | null }[]; text: string }[] {
  const missed = Map.groupBy(
    works.flatMap(({ answers, personId, try: nth }) =>
      nth === 1
        ? answers.flatMap(({ answer, questionKey, verdict }) =>
            verdict === "wrong"
              ? [{ personId, picked: readSavedAnswer(answer).picked, questionKey }]
              : [],
          )
        : [],
    ),
    ({ questionKey }) => questionKey,
  );

  return [...missed]
    .filter(([key, who]) => who.length >= FEWEST_STUCK && texts.has(key))
    .toSorted(([, a], [, b]) => b.length - a.length)
    .slice(0, MOST_STUCK)
    .map(([key, who]) => ({ id: key, said: groupBySaid(who), text: texts.get(key) ?? "" }));
}
