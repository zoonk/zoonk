import "server-only";
import {
  type Filter,
  foundRow,
  matching,
  type Organization,
  tables,
  type TeamsNote,
  type TransactionClient,
} from "@zoonk/db";
import { TEAMS_COMPANY_MODELS, type TeamsCompanyModel } from "@zoonk/db/teams-models";
import { type CountsTeam, openTeamCount } from "./count-team";
import {
  type TeamsAdds,
  type TeamsChanges,
  type TeamsReads,
  type TeamsWrites,
  openTable,
  toDelegateName,
} from "./door-table";
import { type ReachScope, cutFor, cutReads } from "./reach";
import { type ScalarReads, openScalarReads } from "./scalar-reads";

type Look = Pick<Organization, "logo" | "name">;

const LOOK = { columns: { logo: true, name: true } } as const;
const NAMES = ["id", "name"] as const;

/** All that anybody at the company may see of a colleague. */
type TeamsNames = ScalarReads<"TeamsPerson", (typeof NAMES)[number]>;

type NoteArgs = {
  orderBy?: { createdAt: "asc" | "desc" };
  skip?: number;
  take?: number;
  where?: Partial<
    Pick<TeamsNote, "answeredAt" | "id" | "kind" | "lessonId" | "toId" | "trainingId">
  >;
};

type SignedNote = Omit<TeamsNote, "fromId" | "showsName"> & { fromId: string | null };

type Notes = Pick<TeamsChanges<"TeamsNote">, "updateMany"> & {
  count: (args?: Pick<NoteArgs, "where">) => Promise<number>;
  findMany: (args?: NoteArgs) => Promise<SignedNote[]>;
};

type Tables<Model extends TeamsCompanyModel> = {
  [Name in Model as Uncapitalize<Name>]: TeamsReads<Name> & TeamsWrites<Name>;
};

type RecordModel =
  | "TeamsMessage"
  | "TeamsNote"
  | "TeamsPerson"
  | "TeamsProof"
  | "TeamsShownPractice"
  | "TeamsStay"
  | "TeamsWork";

export type CompanyDb = Tables<
  Exclude<TeamsCompanyModel, RecordModel | "TeamsCompany" | "TeamsHistory" | "TeamsImport">
> &
  CountsTeam & {
    names: TeamsNames;
    organization: { change: (look: Partial<Look>) => Promise<void>; read: () => Promise<Look> };
    teamsCompany: Pick<TeamsChanges<"TeamsCompany">, "updateMany" | "updateManyAndReturn"> &
      TeamsReads<"TeamsCompany">;
  };

/** Already cut to whoever this person reaches. */
export type PeopleDb = CompanyDb &
  Tables<"TeamsImport" | "TeamsMessage" | "TeamsPerson" | "TeamsStay" | "TeamsWork"> & {
    teamsHistory: TeamsReads<"TeamsHistory">;
    teamsNote: Notes;
    teamsProof: TeamsAdds<"TeamsProof"> & TeamsReads<"TeamsProof">;
    teamsShownPractice: Pick<TeamsChanges<"TeamsShownPractice">, "updateMany"> &
      TeamsReads<"TeamsShownPractice">;
  };

function signNote({ fromId, showsName, ...note }: TeamsNote): SignedNote {
  return { ...note, fromId: showsName ? fromId : null };
}

function openNotes(table: object): Notes {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The notes' own table, before a name is left off.
  const notes = table as Pick<TeamsChanges<"TeamsNote">, "updateMany"> & {
    count: (args: object) => Promise<number>;
    findMany: (args: object) => Promise<TeamsNote[]>;
  };

  return {
    count: (args = {}) => notes.count(args),
    findMany: async (args = {}) => {
      const found = await notes.findMany(args);
      return found.map((note) => signNote(note));
    },
    updateMany: notes.updateMany,
  };
}

function openOrganization(
  tx: TransactionClient,
  organizationId: string,
): CompanyDb["organization"] {
  const where = { id: organizationId } satisfies Filter<"organizations">;

  return {
    change: async ({ logo, name }) => {
      foundRow(
        await tx
          .update(tables.organizations)
          .set({ logo, name })
          .where(matching.organizations(where))
          .returning({ id: tables.organizations.id }),
      );
    },
    read: () => tx.query.organizations.findFirst({ ...LOOK, where }).then(foundRow),
  };
}

export type CompanyScope = ReachScope & { organizationId: string };

/**
 * It adds the company to every query and cuts people's records to the ones this person reaches, so neither
 * can be forgotten, and no person's own table is in it.
 */
export function companyDb(tx: TransactionClient, scope: CompanyScope): PeopleDb {
  const { organizationId } = scope;

  const dataTables = TEAMS_COMPANY_MODELS.map((model) => {
    const cut = cutFor(model, scope);

    const table = openTable({
      filled: { organizationId },
      filter: { organizationId, ...(cut && { AND: [cut] }) },
      model,
      prepare: cutReads(model, scope),
      tx,
    });

    return [toDelegateName(model), model === "TeamsNote" ? openNotes(table) : table];
  });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One table for each model, with what its type names.
  return {
    ...Object.fromEntries(dataTables),
    ...openTeamCount(tx, organizationId),
    names: openScalarReads({
      columns: NAMES,
      filter: { organizationId },
      model: "TeamsPerson",
      tx,
    }),
    organization: openOrganization(tx, organizationId),
  } as PeopleDb;
}
