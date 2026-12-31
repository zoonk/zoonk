import { foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import {
  droppedListInput,
  getUndoEnd,
  listRecent,
  startList,
  startedListOutput,
} from "./_utils/dropped-list";
import { readListToAdd } from "./_utils/known-people";
import { agreedSchema, madeSchema, planSchema } from "./_utils/list-contract";
import { firstRowOf } from "./list/find-who";
import { isEmail } from "./list/match-columns";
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

const MAX_EMAIL = 254;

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
  run: async ({ actor, db }, { emails, listId }) => {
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

    const { rowCount } = await db
      .update(tables.teamsImports)
      .set({ rows: { ...dropped, listed } })
      .where(matching.teamsImports({ appliedAt: { isNull: true }, id: listId }));

    return rowCount
      ? { aboutId: listId, after: null, before: null, output: { id: listId } }
      : refuse("alreadyAdded");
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
