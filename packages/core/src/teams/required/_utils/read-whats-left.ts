import "server-only";
import { prisma } from "@zoonk/db";
import { type TeamsWhere } from "@zoonk/db/teams-models";
import { PAPER_CARD_IDS } from "../../../requirements/certificate-fields";
import { type PeopleDb } from "../../access/company-db";
import { systemDb } from "../../access/system-db";
import { WITH_ITS_RULES, addTheirs, listWorkNeeds } from "../../work/_utils/open-works";
import { type WhatsLeft, toWhatsLeft } from "./whats-left";

/**
 * What's left of these trainings for the people this door reaches, by work, where there's something to say. It reads
 * how far each of them is, which is their own, so nothing but `toWhatsLeft` leaves here.
 */
export async function readWhatsLeft(
  db: PeopleDb,
  {
    now,
    organizationId,
    trainings,
  }: { now: Date; organizationId: string; trainings: TeamsWhere<"TeamsTraining"> },
): Promise<ReadonlyMap<string, WhatsLeft>> {
  const works = await db.teamsWork.findMany({
    include: WITH_ITS_RULES,
    orderBy: [{ startedOn: "asc" }, { id: "asc" }],
    where: {
      // Nothing is ever said of anybody else.
      OR: [
        { taughtOn: { not: null } },
        { training: { policyHash: { not: null } } },
        { training: { cardId: { in: [...PAPER_CARD_IDS] } } },
      ],
      doneOn: null,
      kind: "training",
      startedOn: { not: null },
      training: trainings,
    },
  });

  if (works.length === 0) {
    return new Map();
  }

  const open = await addTheirs(systemDb(prisma, organizationId), { now, works });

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
