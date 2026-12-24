import { DbNull } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { endStays, openStays } from "../people/stays";
import { UNDO_DAYS, madeSchema } from "./_utils/list-contract";
import { NO_INVITATION } from "./tokens";

/** Puts everything back as it was before a list. Whoever it added leaves, and whoever never came in goes with it. */
export const undoPeopleList = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ listId: uuidSchema() }),
  name: "undoPeopleList",
  needs: "runs",
  output: z.object({ removed: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { listId }) => {
    const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "people" } });

    if (!list?.appliedAt) {
      return notThere();
    }

    const made = madeSchema.safeParse(list.made);
    const isLate = now.getTime() - list.appliedAt.getTime() > UNDO_DAYS * MS_PER_DAY;

    if (list.undoneAt || isLate || !made.success) {
      return refuse("tooLate");
    }

    const { added, changed, ended, groups, joined, left } = made.data;
    const { organizationId } = actor;

    const owners = await db.teamsPerson.count({
      where: {
        id: { in: [...added, ...changed.map(({ id }) => id), ...left.map((one) => one.personId)] },
        leftOn: null,
        role: "owns",
      },
    });

    if (owners > 0 && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    if ((await endStays(tx, { now, organizationId, personIds: added })) === "lastOwner") {
      return refuse("lastOwner");
    }

    const kept = await db.teamsProof.findMany({
      select: { personId: true },
      where: { personId: { in: added } },
    });

    await db.teamsPerson.deleteMany({
      where: {
        id: { in: added, notIn: kept.flatMap(({ personId }) => (personId ? [personId] : [])) },
        userId: null,
        works: { none: {} },
      },
    });

    await Promise.all(
      changed.map(({ before: { firstDay, ...before }, hadCome, id }) =>
        db.teamsPerson.updateMany({
          data: {
            ...before,
            // Whoever came in by the email this takes back goes with it.
            ...("email" in before && { ...NO_INVITATION, ...(!hadCome && { userId: null }) }),
            ...(firstDay !== undefined && { firstDay: firstDay ? new Date(firstDay) : null }),
          },
          where: { id },
        }),
      ),
    );

    await Promise.all(
      joined.map(({ groupId, personId }) =>
        db.teamsGroupPerson.deleteMany({ where: { groupId, personId } }),
      ),
    );

    await db.teamsGroupPerson.createMany({
      data: left.map((member) => ({ ...member, joinedOn: toUTCMidnight(now) })),
      skipDuplicates: true,
    });

    await db.teamsGroup.deleteMany({
      where: { id: { in: groups }, people: { none: {} }, targets: { none: {} } },
    });

    await openStays(tx, { now, organizationId, personIds: ended });

    await db.teamsImport.updateMany({
      data: { made: DbNull, rows: DbNull, undoneAt: now },
      where: { id: listId },
    });

    return {
      aboutId: listId,
      after: null,
      before: { added: added.length, fileName: list.fileName },
      output: { removed: added.length },
    };
  },
  tool: false,
});
