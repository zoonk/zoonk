import "server-only";
import { asc, db } from "@zoonk/db";
import { type TeamsWhere } from "@zoonk/db/teams-models";
import { PAPER_CARD_IDS } from "../../../requirements/certificate-fields";
import { type PeopleDb } from "../../access/company-db";
import { systemDb } from "../../access/system-db";
import { WITH_ITS_RULES, addTheirs, listWorkNeeds } from "../../work/_utils/open-works";
import { type WhatsLeft, toWhatsLeft } from "./whats-left";

/** It reads how far each person is, which is their own, so nothing but `toWhatsLeft` leaves here. */
export async function readWhatsLeft(
  client: PeopleDb,
  {
    now,
    organizationId,
    trainings,
  }: { now: Date; organizationId: string; trainings: TeamsWhere<"TeamsTraining"> },
): Promise<ReadonlyMap<string, WhatsLeft>> {
  const works = await client.query.teamsWorks.findMany({
    ...WITH_ITS_RULES,
    orderBy: (row) => [asc(row.startedOn), asc(row.id)],
    where: {
      OR: [
        { taughtOn: { isNotNull: true } },
        { training: { policyHash: { isNotNull: true } } },
        { training: { cardId: { in: [...PAPER_CARD_IDS] } } },
      ],
      doneOn: { isNull: true },
      kind: "training",
      startedOn: { isNotNull: true },
      training: trainings,
    },
  });

  if (works.length === 0) {
    return new Map();
  }

  const open = await addTheirs(systemDb(db, organizationId), { now, works });

  return new Map(
    open.flatMap((work) => {
      const left = toWhatsLeft(listWorkNeeds(work), {
        isLaw: work.card !== null,
        wasTaught: work.work.taughtOn !== null,
      });

      return left ? [[work.work.id, left] as const] : [];
    }),
  );
}
