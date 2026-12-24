import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findOpenList, readWhatsThere } from "./_utils/known-people";
import {
  MAX_CELL,
  MAX_COLUMNS,
  MAX_FILE_NAME,
  MAX_ROWS,
  UNDO_DAYS,
  agreedSchema,
  madeSchema,
  planSchema,
} from "./_utils/list-contract";
import { matchColumns } from "./list/match-columns";
import { firstRowOf, planList } from "./list/plan-list";
import { readPeople } from "./list/read-people";

/** Keeps the lines of a list as code read them. Nothing changes until somebody adds them. */
export const startPeopleList = defineTeamsChange({
  input: z.strictObject({
    fileName: z.string().trim().max(MAX_FILE_NAME).nullable(),
    rows: z.array(z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS)).max(MAX_ROWS),
  }),
  name: "startPeopleList",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { fileName, rows }) => {
    const matched = matchColumns(rows);
    const { country } = await db.teamsCompany.findFirstOrThrow({ select: { country: true } });
    const listed = matched ? readPeople(matched, { country }) : [];

    if (listed.length === 0) {
      return refuse("nobodyFound");
    }

    const list = await db.teamsImport.create({ data: { fileName, kind: "people", rows: listed } });

    return {
      aboutId: list.id,
      after: { fileName, lines: listed.length },
      before: null,
      output: { id: list.id },
    };
  },
  tool: false,
});

/** What a list would do now, and only the doubts. */
export const readPeopleList = defineTeamsRead({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "readPeopleList",
  needs: "runs",
  output: planSchema,
  reach: "people",
  run: async ({ actor, db }, { listId }) => {
    const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "people" } });

    if (list?.appliedAt) {
      return refuse("alreadyAdded");
    }

    const [open, there] = await Promise.all([findOpenList(db, listId), readWhatsThere(db, actor)]);

    if (!open) {
      return notThere();
    }

    const { added, changed, ...plan } = planList({
      ...there,
      isFile: open.list.fileName !== null,
      listed: open.listed,
    });

    return {
      ...plan,
      added: added.map(({ email, name, rows, teams: [team = null] }) => ({
        email,
        name,
        row: firstRowOf({ rows }),
        team,
      })),
      changed: changed.map(({ after, id, name, teams: [team = null] }) => ({
        email: after.email ?? null,
        id,
        name,
        number: after.number ?? null,
        place: after.place ?? null,
        team,
      })),
      fileName: open.list.fileName,
      id: listId,
    };
  },
  tool: false,
});

/** Lists being added or undone, with how far they got, and the ones that can still be undone. The newest first. */
export const listPeopleLists = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPeopleLists",
  needs: "runs",
  output: z.array(
    z.object({
      added: z.int().nonnegative(),
      appliedAt: z.date(),
      /** People already moved, of `total`, while it's being added. */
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
    const lists = await db.teamsImport.findMany({
      orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
      where: {
        appliedAt: { gt: new Date(now.getTime() - UNDO_DAYS * MS_PER_DAY) },
        kind: "people",
      },
    });

    return lists.flatMap(({ appliedAt, fileName, id, made: saved, rows }) => {
      const made = madeSchema.safeParse(saved).data;
      const agreed = agreedSchema.safeParse(rows).data;

      if (!appliedAt || !made || !agreed || made.state === "undone") {
        return [];
      }

      const { add, change, leave } = agreed;

      return [
        {
          added: made.added.length,
          appliedAt,
          done: made.added.length + made.changedCount + made.leftCount,
          fileName,
          id,
          state: made.state,
          total: add.length + change.length + leave.length,
          undoUntil: new Date(appliedAt.getTime() + UNDO_DAYS * MS_PER_DAY),
        },
      ];
    });
  },
  tool: false,
});
