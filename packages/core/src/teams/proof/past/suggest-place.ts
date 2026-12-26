import { type Place } from "../../../requirements/where";
import { toPlainWords } from "../../library/law-words";
import { findNamedLaw } from "../../library/named-law";
import { findLikeliest } from "./find-likeliest";

/** A training on the company's list, by the names it goes by. */
export type ListedTraining = { cardId: string | null; id: string; title: string };

/**
 * What a training somebody took before counts for: one of the company's by its own name, then the law it names there,
 * on the list or not, then a course of the company's that shares its words. A law is never taken for one it only
 * sounds like. Its card's id where it isn't on the list yet.
 */
export function suggestPlace(
  title: string | null,
  { place, trainings }: { place: Place; trainings: readonly ListedTraining[] },
): string | null {
  if (!title) {
    return null;
  }

  const same = trainings.find((training) => toPlainWords(training.title) === toPlainWords(title));

  if (same) {
    return same.id;
  }

  const idOf = new Map(trainings.flatMap(({ cardId, id }) => (cardId ? [[cardId, id]] : [])));
  const law = findNamedLaw(title, { listedIds: new Set(idOf.keys()), place });

  return law
    ? (idOf.get(law.id) ?? law.id)
    : findLikeliest(
        title,
        trainings
          .filter(({ cardId }) => cardId === null)
          .map(({ id, title: words }) => ({ id, words: [words] })),
      );
}
