import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { type SchoolsDb, besideSchools } from "../access/in-schools";
import { writeElsewhere } from "../history/write-elsewhere";
import { followRoundsAgain } from "../rounds/follow-round";
import { deleteUnopenedSchool } from "../schools/delete-school";
import { holdTownOf } from "./hold-school";
import { isUnopened } from "./leave-town";

type Pair = { schoolId: string; townId: string };

/** The empty ones the town had for this same official school, whose place it takes. */
async function dropEmptyCopies(tx: TransactionClient, { schoolId, townId }: Pair): Promise<void> {
  const school = await tx.query.schools.findFirst({
    columns: { officialSchoolId: true },
    where: { id: schoolId },
  });

  if (!school?.officialSchoolId) {
    return;
  }

  const copies = await tx.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: {
      id: { ne: schoolId },
      logins: false,
      officialSchoolId: school.officialSchoolId,
      parentId: townId,
    },
  });

  for (const { id } of copies) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await holdTownOf(tx, id);

    // oxlint-disable-next-line no-await-in-loop -- As above.
    if (await isUnopened(tx, id)) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await deleteUnopenedSchool(tx, id);
    }
  }
}

/** Only a town our team confirmed, and only while the school is in none. */
async function joinTown(tx: TransactionClient, { schoolId, townId }: Pair): Promise<void> {
  const town = await tx.query.schools.findFirst({
    columns: { id: true },
    where: { confirmedAt: { isNotNull: true }, id: townId, kind: "network" },
  });

  if (!town) {
    return refuse("answered");
  }

  await tx
    .update(tables.schools)
    .set({ parentId: townId })
    .where(matching.schools({ id: schoolId, parentId: { isNull: true } }));

  await dropEmptyCopies(tx, { schoolId, townId });
}

/** What the town asked, whatever the school said to it before. Null when it never did. */
function findAsk(db: SchoolsDb, { schoolId, townId }: Pair) {
  return db.query.schoolTownAsks.findFirst({ where: { schoolId, townId } });
}

/**
 * Whoever leads a school answers a town that asked for it. Yes lets the town's office read it from this moment, as
 * giving somebody a role does. No is for good: the town can't ask again, and only the school can still say yes.
 */
export const answerTown = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: z.strictObject({ isYes: z.boolean(), schoolId: uuidSchema(), townId: uuidSchema() }),
  name: "answerTown",
  output: z.object({ isNew: z.boolean() }),
  run: async ({ actor, db, mayUntil, now, school }, { isYes, townId }) => {
    // Whoever is only here for a while doesn't decide what lasts.
    if (!mayUntil(null)("change", "roles")) {
      return refuse("notYours");
    }

    const inTown = await holdTownOf(db, school.id);
    const ask = await findAsk(db, { schoolId: school.id, townId });
    const isSaid = isYes ? inTown === townId : Boolean(ask?.refusedAt);

    // Sent twice, it was said already.
    if (isSaid) {
      return { after: { isYes }, before: null, output: { isNew: false } };
    }

    if (!ask) {
      return refuse("answered");
    }

    if (isYes && inTown) {
      return refuse("inAnotherTown");
    }

    const name = await readActorName({ db, personId: actor.personId });
    const answered = { school: school.name };

    await besideSchools(db, async (tx) => {
      if (isYes) {
        await joinTown(tx, { schoolId: school.id, townId });
      }

      await writeElsewhere({
        actor: { name, role: actor.role },
        after: answered,
        // A test the town is giving now is for its new school's classes too.
        also: isYes ? (client) => followRoundsAgain(client, now) : undefined,
        area: "schools",
        capability: isYes ? "schoolJoinedTown" : "schoolSaidNo",
        schoolId: townId,
        tx,
      });
    });

    // It has a town now, so what others still ask is over. A no it said to another stays for good.
    await (isYes
      ? db
          .delete(tables.schoolTownAsks)
          .where(
            matching.schoolTownAsks({
              OR: [{ townId }, { refusedAt: { isNull: true } }],
              schoolId: school.id,
            }),
          )
      : db
          .update(tables.schoolTownAsks)
          .set({ refusedAt: now })
          .where(matching.schoolTownAsks({ schoolId: school.id, townId })));

    return { after: { isYes }, before: null, output: { isNew: true } };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
