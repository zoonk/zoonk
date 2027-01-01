import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import {
  droppedListInput,
  getUndoEnd,
  listRecent,
  saveRows,
  startList,
  startedListOutput,
} from "./_utils/dropped-list";
import { readListToAdd } from "./_utils/known-people";
import { agreedSchema, madeSchema, planSchema } from "./_utils/list-contract";
import { firstRowOf } from "./list/find-who";
import { MAX_EMAIL, isEmail } from "./list/match-columns";
import { planList } from "./list/plan-list";
import { readDropped } from "./list/read-people-sheets";

export const startPeopleList = defineTeamsChange({
  input: droppedListInput,
  name: "startPeopleList",
  needs: "runs",
  output: startedListOutput,
  reach: "people",
  run: async ({ db, now }, { fileName, isWhole, sheets }) => {
    const [{ country }, teams, { today }, known] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { country: true } }).then(foundRow),
      db.query.teamsGroups.findMany({ columns: { name: true } }),
      readToday(db, now),
      db.query.teamsPeople.findMany({
        columns: { email: true, id: true, name: true },
        orderBy: { id: "asc" },
        where: { importId: { isNotNull: true }, leftOn: { isNull: true } },
      }),
    ]);

    const rows = readDropped(
      { isWhole, sheets },
      { country, known, teams: teams.map(({ name }) => name), today },
    );

    const lines = rows.listed.length;

    return lines === 0
      ? refuse("nobodyFound")
      : startList(db, { fileName, kind: "people", lines, rows });
  },
  tool: false,
});

/** What somebody types beside whoever a list has no email for. The plan is made again from it. */
export const writeListEmails = defineTeamsChange({
  input: z.strictObject({
    /** By the line's row. */
    emails: z.record(z.string(), z.string().trim().toLowerCase().max(MAX_EMAIL)),
    listId: uuidSchema(),
  }),
  name: "writeListEmails",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now }, { emails, listId }) => {
    // Written to before it's read, so two corrections at once take turns and each starts from the other's.
    await db
      .update(tables.teamsImports)
      .set({ updatedAt: now })
      .where(eq(tables.teamsImports.id, listId));

    const { dropped } = await readListToAdd(db, { actor, listId });

    const listed = dropped.listed.map((person) => {
      const typed = emails[String(person.row)];

      if (!typed) {
        return person;
      }

      return isEmail(typed)
        ? { ...person, email: typed, mistyped: null }
        : { ...person, email: null, mistyped: typed };
    });

    return saveRows(db, { listId, rows: { ...dropped, listed } });
  },
  tool: false,
});

export const readPeopleList = defineTeamsRead({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "readPeopleList",
  needs: "runs",
  output: planSchema,
  reach: "people",
  run: async ({ actor, db }, { listId }) => {
    const { dropped, list, there } = await readListToAdd(db, { actor, listId });

    const { added, changed, ...plan } = planList({
      ...there,
      ...dropped,
      isFile: list.fileName !== null,
    });

    const sheetOf = new Map(dropped.listed.map(({ row, sheet }) => [row, sheet]));

    return {
      ...plan,
      added: added.map(({ email, firstDay, name, rows, teams }) => ({
        email,
        firstDay,
        name,
        row: firstRowOf({ rows }),
        sheet: sheetOf.get(firstRowOf({ rows })) ?? null,
        teams,
      })),
      changed: changed.map(({ after, id, name, teams }) => ({
        email: after.email ?? null,
        firstDay: after.firstDay ?? null,
        id,
        name,
        number: after.number ?? null,
        place: after.place ?? null,
        teams,
      })),
      fileName: list.fileName,
      id: listId,
    };
  },
  tool: false,
});

/** Who the people of a list are at the company, once all of them are in. */
export const readListed = defineTeamsRead({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "readListed",
  needs: "runs",
  output: z.object({ personIds: z.array(uuidSchema()) }),
  reach: "people",
  run: async ({ db }, { listId }) => {
    const list = await db.query.teamsImports.findFirst({ where: { id: listId, kind: "people" } });
    const agreed = agreedSchema.safeParse(list?.rows);

    if (!agreed.success) {
      return notThere();
    }

    const { add, there } = agreed.data;

    const added = await db.query.teamsPeople.findMany({
      columns: { id: true },
      where: {
        approvedAt: { isNotNull: true },
        email: { in: add.map(({ email }) => email) },
        leftOn: { isNull: true },
      },
    });

    // Somebody given less than what was pressed would never hear of it.
    return added.length < add.length
      ? refuse("stillAdding")
      : { personIds: [...there, ...added.map(({ id }) => id)] };
  },
  tool: false,
});

export const listPeopleLists = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPeopleLists",
  needs: "runs",
  output: z.array(
    z.object({
      added: z.int().nonnegative(),
      appliedAt: z.date(),
      done: z.int().nonnegative(),
      fileName: z.string().nullable(),
      id: uuidSchema(),
      state: z.enum(["adding", "added", "undoing"]),
      total: z.int().nonnegative(),
      undoUntil: z.date(),
    }),
  ),
  reach: "people",
  run: async ({ db, now }) => {
    const lists = await listRecent(db, { kind: "people", now });

    const read = lists.map(({ made, rows, ...list }) => ({
      ...list,
      agreed: agreedSchema.safeParse(rows).data,
      made: madeSchema.safeParse(made).data,
    }));

    return read.flatMap(({ agreed, appliedAt, fileName, id, made }) => {
      if (!appliedAt || !made || !agreed || made.state === "undone") {
        return [];
      }

      const { add, change, leave } = agreed;

      return [
        {
          added: made.added.length,
          appliedAt,
          done: made.addedCount + made.changedCount + made.leftCount,
          fileName,
          id,
          state: made.state,
          total: add.length + change.length + leave.length,
          undoUntil: getUndoEnd(appliedAt),
        },
      ];
    });
  },
  tool: false,
});
