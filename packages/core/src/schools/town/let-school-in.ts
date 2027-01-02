import "server-only";
import { type TransactionClient, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { besideSchools, setUpNewSchool } from "../access/in-schools";
import { writeElsewhere } from "../history/write-elsewhere";
import { canSomeoneGiveRoles } from "../roles/role-rules";
import { followRoundsAgain } from "../rounds/follow-round";
import { deleteUnopenedSchool } from "../schools/delete-school";
import { readSchoolSettings } from "../schools/school-settings";
import { holdTownOf, mustBeConfirmed } from "./hold-school";
import { isUnopened } from "./leave-town";

type Pair = { schoolId: string; townId: string };

/**
 * It takes the place of the empty ones the town has for the same official school. One that somebody is in stays as
 * it is, and the office takes that one off its list before another has its place.
 */
async function takePlace(tx: TransactionClient, { schoolId, townId }: Pair): Promise<void> {
  const { officialSchoolId } = foundRow(
    await tx.query.schools.findFirst({
      columns: { officialSchoolId: true },
      where: { id: schoolId },
    }),
  );

  const copies = officialSchoolId
    ? await tx.query.schools.findMany({
        columns: { id: true },
        orderBy: { id: "asc" },
        where: { id: { ne: schoolId }, officialSchoolId, parentId: townId },
      })
    : [];

  for (const { id } of copies) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await holdTownOf(tx, id);

    // oxlint-disable-next-line no-await-in-loop -- As above.
    if (!(await isUnopened(tx, id))) {
      refuse("alreadyHere");
    }

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await deleteUnopenedSchool(tx, id);
  }
}

/** Whoever said yes still answers for the school, and not only somebody they left it to. */
async function mustStillLead(
  tx: TransactionClient,
  { schoolId, userId }: { schoolId: string; userId: string },
): Promise<void> {
  const { kind, settings } = foundRow(
    await tx.query.schools.findFirst({
      columns: { kind: true, settings: true },
      where: { id: schoolId },
    }),
  );

  let leads = false;

  await setUpNewSchool({ id: schoolId, tx }, async (db) => {
    leads = await canSomeoneGiveRoles({
      db,
      isLasting: true,
      now: new Date(),
      school: { kind, settings: readSchoolSettings(settings) },
      userId,
    });
  });

  if (!leads) {
    refuse("changed");
  }
}

/**
 * A town's office lets in the school whose yes it got, or not, by who said it: only the office knows if that's who
 * runs the school. From this moment the town reads the school, and the school has what the town gives and confirms.
 * Turned down, nothing of it changes, and it isn't told apart from a town that never asked.
 */
export const letSchoolIn = defineSchoolChange({
  alsoChanges: ["classes", "roles"],
  area: "schools",
  input: z.strictObject({
    insideId: uuidSchema(),
    isYes: z.boolean(),
    schoolId: uuidSchema().describe("The town's"),
    /** Whom the screen said it was, since an account's name and address are its owner's to change. */
    seen: z.strictObject({ email: z.string(), name: z.string() }),
  }),
  name: "letSchoolIn",
  output: z.object({ isNew: z.boolean() }),
  run: async ({ actor, db, mayUntil, now, school: town }, { insideId, isYes, seen }) => {
    mustBeConfirmed(town);

    // Whoever is only in the office for a while doesn't decide what lasts.
    if (!mayUntil(null)("change", "schools")) {
      return refuse("notYours");
    }

    const name = await readActorName({ db, personId: actor.personId });

    const answered = await besideSchools(db, async (tx) => {
      const inTown = await holdTownOf(tx, insideId);

      // Sent twice, it's in already.
      if (isYes && inTown === town.id) {
        return { isNew: false, school: "" };
      }

      const ask = await tx.query.schoolTownAsks.findFirst({
        where: { schoolId: insideId, townId: town.id },
        with: { school: { columns: { name: true } } },
      });

      const acceptedBy =
        ask?.acceptedById &&
        (await tx.query.users.findFirst({
          columns: { email: true, id: true, name: true },
          where: { id: ask.acceptedById },
        }));

      if (!ask || !acceptedBy) {
        return refuse("answered");
      }

      if (acceptedBy.email !== seen.email || acceptedBy.name !== seen.name) {
        return refuse("changed");
      }

      if (isYes) {
        if (inTown) {
          return refuse("inAnotherTown");
        }

        await mustStillLead(tx, { schoolId: insideId, userId: acceptedBy.id });
        await takePlace(tx, { schoolId: insideId, townId: town.id });

        await tx
          .update(tables.schools)
          .set({ parentId: town.id })
          .where(matching.schools({ id: insideId, parentId: { isNull: true } }));
      }

      // One that's in a town has no other town to answer. A no it said to one stays for good.
      await tx
        .delete(tables.schoolTownAsks)
        .where(
          matching.schoolTownAsks({
            OR: isYes
              ? [{ townId: town.id }, { refusedAt: { isNull: true } }]
              : [{ townId: town.id }],
            schoolId: insideId,
          }),
        );

      await writeElsewhere({
        actor: { name, role: actor.role },
        after: { town: town.name },
        area: "roles",
        capability: isYes ? "townLetIn" : "townTurnedDown",
        schoolId: insideId,
        tx,
      });

      return { isNew: true, school: ask.school.name };
    });

    if (isYes && answered.isNew) {
      // A test the town is giving now is for its new school's classes too.
      await followRoundsAgain(db, now);
    }

    return {
      after: { isYes, school: answered.school },
      before: null,
      output: { isNew: answered.isNew },
    };
  },
  target: ({ schoolId }) => ({ officeOf: schoolId }),
});
