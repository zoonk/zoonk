import { foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere, refuse } from "../access/teams-answer";
import { startList, startedListOutput } from "../joining/_utils/dropped-list";
import { type Dropped } from "../joining/_utils/list-contract";
import { readPeopleSheets } from "../joining/list/read-people-sheets";
import { readToday } from "../people/_utils/read-today";
import { findPastList, readListedPeople } from "./_utils/past-list";
import { planPast } from "./past/plan-past";

/** Whoever a list names that the company doesn't have, as a list of people to add like any other. */
export const startStrangers = defineTeamsChange({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "startStrangers",
  needs: "runs",
  output: startedListOutput,
  reach: "people",
  run: async ({ db, now }, { listId }) => {
    const found = await findPastList(db, listId);

    if (!found) {
      return notThere();
    }

    const [{ country }, people, { today }] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { country: true } }).then(foundRow),
      readListedPeople(db),
      readToday(db, now),
    ]);

    const { strangerPlaces } = planPast({ lines: found.lines, people, places: [] });
    const lines = strangerPlaces.flatMap((place) => found.lines[place] ?? []);

    // One row for each, however many trainings they have.
    const rows = new Map(
      lines.map(({ email, name, number }) => [
        [normalizeString(name), email, number].join("|"),
        [name, email ?? "", number ?? ""],
      ]),
    );

    const listed = readPeopleSheets(
      [{ name: null, rows: [["Name", "Email", "Employee number"], ...rows.values()] }],
      { country, teams: [], today },
    );

    return listed.length > 0
      ? startList(db, {
          fileName: null,
          kind: "people",
          lines: listed.length,
          rows: { columns: [], isWhole: false, listed, seenIds: [], unused: [] } satisfies Dropped,
        })
      : refuse("nobodyFound");
  },
  tool: false,
});

/** A list that was read and not added, for when its people are there. Not kept anymore, it goes. */
export const keepPastList = defineTeamsChange({
  input: z.strictObject({ isKept: z.boolean(), listId: uuidSchema() }),
  name: "keepPastList",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { isKept, listId }) => {
    const found = await findPastList(db, listId);

    if (!found) {
      return notThere();
    }

    const { lines, unread } = found;
    const waiting = matching.teamsImports({ appliedAt: { isNull: true }, id: listId });
    const rows = { isKept: true, kind: "list", lines, unread };

    const count =
      (
        await (isKept
          ? db.update(tables.teamsImports).set({ rows }).where(waiting)
          : db.delete(tables.teamsImports).where(waiting))
      ).rowCount ?? 0;

    return count > 0
      ? { aboutId: listId, after: null, before: null, output: { id: listId } }
      : refuse("alreadyAdded");
  },
  tool: false,
});
