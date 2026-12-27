import "server-only";
import { matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { besideSchools } from "../access/in-schools";
import { writeElsewhere } from "../history/write-elsewhere";
import { holdTownOf } from "./hold-school";

/**
 * Whoever leads a school answers a town that asked for it. Anybody can open a school, so a yes gives neither side
 * anything yet: the town's office sees who said it and lets them in (`letSchoolIn`), or doesn't. No is for good: the
 * town can't ask again, and only the school can still say yes.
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

    const ask = await db.query.schoolTownAsks.findFirst({ where: { schoolId: school.id, townId } });

    const login = await db.query.schoolLogins.findFirst({
      columns: { userId: true },
      where: { personId: actor.personId },
    });

    const isSaid = isYes
      ? inTown === townId || (ask?.acceptedById && ask.acceptedById === login?.userId)
      : ask?.refusedAt;

    // Sent twice, it was said already.
    if (isSaid) {
      return { after: { isYes }, before: null, output: { isNew: false } };
    }

    if (!ask || !login) {
      return refuse("answered");
    }

    if (isYes && inTown) {
      return refuse("inAnotherTown");
    }

    const name = await readActorName({ db, personId: actor.personId });

    await besideSchools(db, async (tx) => {
      const listed = await tx.query.officialSchools.findFirst({
        columns: { name: true },
        where: { schools: { id: school.id } },
      });

      await writeElsewhere({
        actor: { name, role: actor.role },
        // What it calls itself is one more thing the town can't read yet.
        after: { school: listed?.name ?? school.name },
        area: "schools",
        capability: isYes ? "schoolSaidYes" : "schoolSaidNo",
        schoolId: townId,
        tx,
      });
    });

    await db
      .update(tables.schoolTownAsks)
      .set(
        isYes
          ? { acceptedById: login.userId, refusedAt: null }
          : { acceptedById: null, refusedAt: now },
      )
      .where(matching.schoolTownAsks({ schoolId: school.id, townId }));

    return { after: { isYes }, before: null, output: { isNew: true } };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
