import "server-only";
import {
  type Organization,
  type SQL,
  type TeamsNote,
  type TransactionClient,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { TEAMS_COMPANY_TABLES, type TeamsCompanyTable, listColumns } from "@zoonk/db/teams-tables";
import { type ColumnReads, openColumns } from "./column-reads";
import { type CountsTeam, openTeamCount } from "./count-team";
import { type FindsEarlier, openEarlierRows } from "./earlier-rows";
import {
  type Adds,
  type AnyTable,
  type Changes,
  type Counts,
  type Deletes,
  type Groups,
  type Reads,
  type Rules,
  type Runs,
  type Saved,
  type Setting,
  type TableOf,
  openDoor,
} from "./open-door";
import { type FindsLooks, openLooks } from "./open-looks";
import { type ReachScope, cutFor, cutReads } from "./reach";

type Look = Pick<Organization, "logo" | "name">;

const NAMES = ["id", "name"] as const;

/** All that anybody at the company may see of a colleague. */
type TeamsNames = ColumnReads<"teamsPeople", (typeof NAMES)[number]>;

/** What somebody may find a note by: never who wrote it, or whether they left their name off. */
const NOTE_COLUMNS = [
  "answeredAt",
  "createdAt",
  "id",
  "kind",
  "lessonId",
  "toId",
  "trainingId",
] as const;

type NoteColumn = (typeof NOTE_COLUMNS)[number];
type SignedNote = Omit<TeamsNote, "fromId" | "showsName"> & { fromId: string | null };

type NoteReads = {
  findMany: (
    ...args: Parameters<ColumnReads<"teamsNotes", NoteColumn>["findMany"]>
  ) => Promise<SignedNote[]>;
};

/** Nothing comes back from a change here: only its own read knows what to leave out. */
type ChangesUnread<Name extends TeamsCompanyTable> = {
  update: (table: TableOf<Name>) => {
    set: (values: Parameters<Setting<TableOf<Name>>["set"]>[0]) => {
      where: (condition: SQL) => Saved;
    };
  };
};

type RecordTable =
  | "teamsHistories"
  | "teamsImports"
  | "teamsMessages"
  | "teamsNotes"
  | "teamsPeople"
  | "teamsProofs"
  | "teamsShownPractices"
  | "teamsStays"
  | "teamsWorks";

type OpenTable = Exclude<TeamsCompanyTable, RecordTable>;
type AddedTable = Exclude<OpenTable, "teamsCompanies">;

export type CompanyDb = Adds<AddedTable> &
  Changes<OpenTable> &
  Counts<OpenTable> &
  CountsTeam &
  Deletes<AddedTable> &
  FindsLooks &
  Groups<OpenTable> &
  Reads<OpenTable> & {
    names: TeamsNames;
    organization: { change: (look: Partial<Look>) => Promise<void>; read: () => Promise<Look> };
  };

type PeopleTable = "teamsImports" | "teamsMessages" | "teamsPeople" | "teamsStays" | "teamsWorks";

type ReadTable = "teamsHistories" | "teamsProofs" | "teamsShownPractices" | PeopleTable;

/** Already cut to whoever this person reaches. */
export type PeopleDb = Adds<"teamsProofs" | PeopleTable> &
  Changes<PeopleTable> &
  ChangesUnread<"teamsNotes"> &
  ChangesUnread<"teamsShownPractices"> &
  CompanyDb &
  Counts<ReadTable> &
  Deletes<PeopleTable> &
  FindsEarlier &
  Groups<ReadTable> &
  Reads<ReadTable> & { query: { teamsNotes: NoteReads } };

function signNote({ fromId, showsName, ...note }: TeamsNote): SignedNote {
  return { ...note, fromId: showsName ? fromId : null };
}

function openNotes(reads: Runs): NoteReads {
  const notes = openColumns(reads, { by: NOTE_COLUMNS, shows: listColumns("teamsNotes") });

  return {
    findMany: async (args) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Whole rows of this table, before a name is left off.
      const found = (await notes.findMany(args)) as TeamsNote[];
      return found.map((note) => signNote(note));
    },
  };
}

function openOrganization(
  tx: TransactionClient,
  organizationId: string,
): CompanyDb["organization"] {
  return {
    change: async ({ logo, name }) => {
      await tx
        .update(tables.organizations)
        .set({ logo, name })
        .where(eq(tables.organizations.id, organizationId))
        .returning({ id: tables.organizations.id })
        .then(foundRow);
    },
    read: () =>
      tx.query.organizations
        .findFirst({ columns: { logo: true, name: true }, where: { id: organizationId } })
        .then(foundRow),
  };
}

function refuseNotes(table: AnyTable) {
  if (table === tables.teamsNotes) {
    throw new TypeError("A count could say who wrote a note. Read them from `query`.");
  }
}

export type CompanyScope = ReachScope & { organizationId: string };

/**
 * It adds the company to every query and cuts people's records to the ones this person reaches, so neither
 * can be forgotten, and no person's own table is in it.
 */
export function companyDb(tx: TransactionClient, scope: CompanyScope): PeopleDb {
  const whose = { organizationId: scope.organizationId };

  const rules: Rules = Object.fromEntries(
    TEAMS_COMPANY_TABLES.map((name) => {
      const cut = cutFor(name, scope);

      return [
        name,
        {
          filled: whose,
          filter: { ...whose, ...(cut && { AND: [cut] }) },
          prepare: cutReads(name, scope),
        },
      ];
    }),
  );

  const { $count, $groups, ...door } = openDoor(tx, rules);
  const people = openDoor(tx, { teamsPeople: { filled: whose, filter: whose } });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Every table its type names is in `rules`.
  return {
    ...door,
    ...openEarlierRows(tx, scope.organizationId),
    ...openTeamCount(tx, scope.organizationId),
    $count: (...asked: Parameters<typeof $count>) => {
      refuseNotes(asked[0]);
      return $count(...asked);
    },
    $groups: (...asked: Parameters<typeof $groups>) => {
      refuseNotes(asked[0]);
      return $groups(...asked);
    },
    ...openLooks(tx, whose),
    names: openColumns(people.query.teamsPeople, { by: NAMES, shows: NAMES }),
    organization: openOrganization(tx, scope.organizationId),
    query: { ...door.query, teamsNotes: openNotes(door.query.teamsNotes) },
  } as unknown as PeopleDb;
}
