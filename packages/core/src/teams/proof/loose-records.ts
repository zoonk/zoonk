import { type Filter, asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { inTurn } from "../../_utils/in-turn";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { type Place } from "../../requirements/where";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { findNamedLaw } from "../library/named-law";
import { lockKeptTraining } from "../trainings/lock-training";
import { lockProof } from "../work/_utils/lock-people";
import { addOutsideProofs } from "./_utils/outside-proof";
import { findLikeliest } from "./past/find-likeliest";

/** Kept by its own name, since no course of the company's was the one: a list from before, or another school's. */
export const LOOSE_RECORDS = {
  correctedBy: false,
  source: { in: ["beforeZoonk" as const, "elsewhere" as const] },
  trainingId: { isNull: true },
} satisfies Filter<"teamsProofs">;

export const looseSchema = z.object({
  /** The day of the latest one. */
  lastDoneOn: z.iso.date(),
  people: z.int().positive(),
  title: z.string(),
});

type Loose = z.output<typeof looseSchema>;

/** One for each name they were kept by. */
export async function listLoose(db: PeopleDb): Promise<Loose[]> {
  const loose = await db.query.teamsProofs.findMany({
    columns: { doneOn: true, personId: true, title: true },
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: LOOSE_RECORDS,
  });

  return [...Map.groupBy(loose, (proof) => normalizeString(proof.title)).values()].flatMap(
    (same) => {
      const [first] = same;

      return first
        ? [
            {
              lastDoneOn: toIsoDay(new Date(Math.max(...same.map(({ doneOn }) => Number(doneOn))))),
              people: new Set(same.map(({ personId }) => personId)).size,
              title: first.title,
            },
          ]
        : [];
    },
  );
}

/** By their name, the ones that name this law or sound like it. A person says whether they count for it. */
export async function listLooseFor(
  db: PeopleDb,
  { card, place, title }: { card: LawCard; place: Place; title: string },
): Promise<Loose[]> {
  const words = [title, ...Object.values(card.name)];
  const loose = await listLoose(db);
  const listedIds = new Set([card.id]);

  return loose.filter(
    (one) =>
      findNamedLaw(one.title, { listedIds, place }) === card ||
      findLikeliest(one.title, [{ id: title, words }]),
  );
}

/**
 * Each one gets a new row that counts for the training, by its law's own dates, and the one by its own name stays
 * behind it.
 */
export const countLooseRecords = defineTeamsChange({
  input: z.strictObject({
    title: z.string().trim().min(1),
    trainingId: uuidSchema(),
    /** Read on each record, like a correction's. */
    why: z.string().trim().min(1),
  }),
  name: "countLooseRecords",
  needs: "runs",
  output: z.object({ added: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { title, trainingId, why }) => {
    const { organizationId } = actor;
    // Held, so two presses at once count them once.
    const training = await lockKeptTraining(tx, { organizationId, trainingId });

    if (!training.cardId || !findLawCard(training.cardId)) {
      return notThere();
    }

    const loose = await db.query.teamsProofs.findMany({
      columns: { id: true, title: true },
      orderBy: { id: "asc" },
      where: LOOSE_RECORDS,
    });

    const named = loose.filter((proof) => normalizeString(proof.title) === normalizeString(title));
    await inTurn(named, ({ id: proofId }) => lockProof(tx, { organizationId, proofId }));

    // Read again once they're held: somebody may have corrected one, or counted it for another course.
    const same = await db.query.teamsProofs.findMany({
      orderBy: { id: "asc" },
      where: { ...LOOSE_RECORDS, id: { in: named.map(({ id }) => id) } },
    });

    await inTurn(["beforeZoonk", "elsewhere"] as const, (source) =>
      addOutsideProofs(tx, {
        confirmedBy: actor.name,
        importId: null,
        now,
        organizationId,
        proofs: same
          .filter((proof) => proof.source === source)
          .map((proof) => ({
            correctsId: proof.id,
            doneOn: proof.doneOn,
            fileName: proof.fileName,
            fileUrl: proof.fileUrl,
            importId: proof.importId,
            personId: proof.personId,
            taughtBy: proof.taughtBy,
            title: proof.title,
            trainingId,
            validUntil: proof.validUntil,
            why,
          })),
        source,
      }),
    );

    return {
      aboutId: trainingId,
      after: { added: same.length, title },
      before: null,
      output: { added: same.length },
    };
  },
  tool: false,
});
