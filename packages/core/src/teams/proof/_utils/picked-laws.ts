import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { findLawCard } from "../../../requirements/requirements";
import { type Place, holdsIn } from "../../../requirements/where";
import { type PeopleDb } from "../../access/company-db";
import { writeTeamsHistory } from "../../access/history";
import { type TeamsActor } from "../../access/teams-actor";
import { notThere } from "../../access/teams-answer";
import { putLawOnList } from "../../required/_utils/put-law-on-list";

/**
 * A law picked for training somebody took goes on the company's list first, by the word of whoever picked it. The
 * training of each, by its card.
 */
export async function addPickedLaws(
  { actor, db, tx }: { actor: TeamsActor; db: PeopleDb; tx: TransactionClient },
  { ids, place }: { ids: readonly string[]; place: Place },
): Promise<ReadonlyMap<string | null, string>> {
  const cards = ids.flatMap((id) => findLawCard(id) ?? []);

  if (cards.length < ids.length || cards.some(({ places }) => holdsIn(places, place) !== "yes")) {
    return notThere();
  }

  await inTurn(cards, async (card) => {
    const { isNew, training } = await putLawOnList({ db, tx }, { card, schedule: null });

    if (isNew) {
      await writeTeamsHistory(tx, {
        actor,
        entry: {
          aboutId: training.id,
          after: { cardId: card.id, schedule: null },
          before: null,
          what: "addLaw",
        },
      });
    }
  });

  const added = await db.query.teamsTrainings.findMany({
    columns: { cardId: true, id: true },
    where: { cardId: { in: [...ids] } },
  });

  return new Map(added.map(({ cardId, id }) => [cardId, id]));
}
