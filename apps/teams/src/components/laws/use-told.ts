import { type LawCard, type LawCondition } from "@zoonk/core/requirements/requirement-contract";
import { type Place, holdsIn } from "@zoonk/core/requirements/where";
import { useExtracted } from "next-intl";
import { useConditionWords } from "./law-words";

type Clause = { for?: LawCondition; kind: "notRead" | "says" | "silent"; when?: LawCard["name"] };
export type ToldClaim = { condition: string; text: string };

/** What a claim tells, each line with whom it's about. One we didn't read says so, never that the law asks nothing. */
export function useTold(card: LawCard, place: Place) {
  const t = useExtracted();
  const conditionOf = useConditionWords(place);

  return <One extends Clause>(
    clauses: readonly One[],
    say: (clause: Extract<One, { kind: "says" }>) => string,
    { areTogether = false }: { areTogether?: boolean } = {},
  ): ToldClaim[] => {
    const isByPlace = clauses.some(
      (clause) => clause.for?.places && holdsIn(clause.for.places, place) !== "yes",
    );

    const named = new Set(clauses.flatMap((clause) => clause.for?.schedules ?? []));

    // The last one is for whichever schedule the ones above it don't name.
    const schedules = named.size > 0 ? card.schedules?.filter(({ id }) => !named.has(id)) : [];

    const isSaid = (clause: One): clause is Extract<One, { kind: "says" }> =>
      clause.kind === "says";

    const toText = (clause: One) => {
      if (isSaid(clause)) {
        return say(clause);
      }

      return clause.kind === "silent"
        ? t({
            description: "What a law's text says of something, when we read all of it.",
            message: "The law doesn’t say.",
          })
        : t({
            description:
              "In place of what a law says of something, when we haven't read that part of it.",
            message: "We haven’t read this yet.",
          });
    };

    const isForAll = (clause: One) =>
      !clause.for && !clause.when && areTogether && clause.kind === "says";

    const toCondition = (clause: One) => {
      if (clause.for ?? clause.when) {
        return conditionOf(clause, card);
      }

      if (schedules?.length && !isForAll(clause)) {
        return conditionOf({ for: { schedules: schedules.map(({ id }) => id) } }, card);
      }

      return isByPlace && !isForAll(clause)
        ? t({
            description:
              "Over what a law asks in every place not named above it, such as after “Germany” and “Italy”.",
            message: "Everywhere else",
          })
        : "";
    };

    // Under a country's name, what holds in all of them would read as that country's.
    const orderOf = (clause: One) =>
      card.schedules?.findIndex(
        ({ id }) => clause.for?.schedules?.includes(id) ?? schedules?.some((own) => own.id === id),
      ) ?? 0;

    const inOrder = clauses.toSorted(
      (one, other) =>
        (isByPlace ? Number(isForAll(other)) - Number(isForAll(one)) : 0) ||
        (named.size > 0 ? orderOf(one) - orderOf(other) : 0),
    );

    return inOrder.map((clause) => ({ condition: toCondition(clause), text: toText(clause) }));
  };
}
