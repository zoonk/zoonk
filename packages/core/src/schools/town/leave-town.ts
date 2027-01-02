import "server-only";
import { type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readContracts } from "../../contracts/read-contracts";
import { isOwnTrial } from "../../contracts/trials";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { besideSchools, setUpNewSchool } from "../access/in-schools";
import { giveDaysAfterTown } from "../billing/start-trial";
import { writeElsewhere } from "../history/write-elsewhere";
import { findPlans } from "../plans/find-plans";
import { toSchoolPlan } from "../plans/school-plan";
import { deleteUnopenedSchool } from "../schools/delete-school";
import { holdTownOf } from "./hold-school";
import { readAfterTown } from "./town-plan";

type Pair = { schoolId: string; townId: string };

/**
 * The school is on its own from this moment, and the town reads nothing more of it. Its people and records stay as
 * they are. One that lived on the town's plan has days to pick its own.
 */
async function letGo(tx: TransactionClient, { schoolId, townId }: Pair): Promise<void> {
  const now = new Date();
  const holders = [{ id: schoolId, lenderId: townId }];
  const plans = await findPlans({ db: tx, holders, now });

  const { daysAfterTownAt, timeZone } = foundRow(
    await tx.query.schools.findFirst({
      columns: { daysAfterTownAt: true, timeZone: true },
      where: { id: schoolId },
    }),
  );

  const plan = toSchoolPlan({ now, plan: plans.get(schoolId), timeZone });

  await tx
    .update(tables.schools)
    .set({ parentId: null })
    .where(matching.schools({ id: schoolId, parentId: townId }));

  if (readAfterTown({ daysAfterTownAt, plan, townId }) === "days") {
    await giveDaysAfterTown(tx, schoolId);
  }
}

const readOwnContracts = (tx: TransactionClient, schoolId: string) =>
  readContracts({ db: tx, now: new Date(), organizationIds: [schoolId], product: "schools" });

/**
 * Whether somebody was ever in a school, even when their account is gone since. Its invitations are held first, so
 * somebody who is coming in right now is either in already or finds nothing to join.
 */
export async function wasEverIn(tx: TransactionClient, schoolId: string): Promise<boolean> {
  let records = 0;

  await setUpNewSchool({ id: schoolId, tx }, async (client) => {
    await client.execute(
      sql`SELECT 1 FROM school_keys WHERE school_id = ${schoolId}::uuid ORDER BY id FOR UPDATE`,
    );

    const years = await client.$count(tables.schoolYears);

    const used = await client.$count(
      tables.schoolKeys,
      matching.schoolKeys({ kind: "invitation", usedAt: { isNotNull: true } }),
    );

    records = years + used;
  });

  const logins = await tx.$count(tables.schoolLogins, eq(tables.schoolLogins.schoolId, schoolId));

  const agreements = await tx.$count(
    tables.schoolAgreements,
    eq(tables.schoolAgreements.schoolId, schoolId),
  );

  const contracts = await readOwnContracts(tx, schoolId);
  return records + logins + agreements > 0 || contracts.some((one) => isOwnTrial(one));
}

/** Whether nothing would be lost with it: nobody was ever in, and it has no plan of its own. */
export async function isUnopened(tx: TransactionClient, schoolId: string): Promise<boolean> {
  if (await wasEverIn(tx, schoolId)) {
    return false;
  }

  return (await readOwnContracts(tx, schoolId)).length === 0;
}

/** Whoever leads a school takes it out of its town. The town can't ask for it again, and the school can say yes to it. */
export const leaveTown = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: z.strictObject({ schoolId: uuidSchema(), townId: uuidSchema() }),
  name: "leaveTown",
  output: z.object({}),
  run: async ({ actor, db, mayUntil, now, school }, { townId }) => {
    if (!mayUntil(null)("change", "roles")) {
      return refuse("notYours");
    }

    if ((await holdTownOf(db, school.id)) !== townId) {
      return refuse("answered");
    }

    const name = await readActorName({ db, personId: actor.personId });

    await besideSchools(db, async (tx) => {
      await letGo(tx, { schoolId: school.id, townId });

      await writeElsewhere({
        actor: { name, role: actor.role },
        after: { school: school.name },
        area: "schools",
        capability: "schoolLeftTown",
        schoolId: townId,
        tx,
      });
    });

    await db
      .insert(tables.schoolTownAsks)
      .values({ askedAt: now, askedByName: "", refusedAt: now, schoolId: school.id, townId })
      .onConflictDoNothing();

    return { after: { town: "" }, before: { town: school.networkName ?? "" }, output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/**
 * A town lets go of one of its schools. One that somebody ever signed in to stays theirs, with everything in it. One
 * nobody was ever in, such as one added by mistake, is gone, and its real principal finds it free.
 */
export const endTownSchool = defineSchoolChange({
  alsoChanges: ["classes", "roles"],
  area: "schools",
  input: z.strictObject({ insideId: uuidSchema(), schoolId: uuidSchema().describe("The town's") }),
  name: "endTownSchool",
  output: z.object({ isGone: z.boolean(), name: z.string() }),
  run: async ({ actor, db, mayUntil, school: town }, { insideId }) => {
    // Whoever is only in the office for a while doesn't decide what lasts.
    if (!mayUntil(null)("change", "schools")) {
      return refuse("notYours");
    }

    const actorName = await readActorName({ db, personId: actor.personId });

    const ended = await besideSchools(db, async (tx) => {
      if ((await holdTownOf(tx, insideId)) !== town.id) {
        return refuse("answered");
      }

      const inside = await tx.query.schools.findFirst({
        columns: { name: true, officialSchoolId: true },
        where: { id: insideId },
      });

      const isGone = await isUnopened(tx, insideId);

      if (isGone) {
        await deleteUnopenedSchool(tx, insideId);

        // It isn't one of the town's, so whoever opened it on their own isn't asked anymore.
        await tx
          .delete(tables.schoolTownAsks)
          .where(
            matching.schoolTownAsks({
              refusedAt: { isNull: true },
              school: { officialSchoolId: inside?.officialSchoolId ?? { in: [] } },
              townId: town.id,
            }),
          );
      } else {
        await letGo(tx, { schoolId: insideId, townId: town.id });

        await writeElsewhere({
          actor: { name: actorName, role: actor.role },
          after: { town: town.name },
          area: "roles",
          capability: "townLetGo",
          schoolId: insideId,
          tx,
        });
      }

      return { isGone, name: inside?.name ?? "" };
    });

    return { after: { school: "" }, before: { school: ended.name }, output: ended };
  },
  target: ({ schoolId }) => ({ officeOf: schoolId }),
});
