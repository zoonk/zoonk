import "server-only";
import { type Filter, type SQL, type TeamsPerson, type TransactionClient } from "@zoonk/db";
import {
  type NewValues,
  TEAMS_OWN_TABLES,
  type TeamsColumn,
  type TeamsOwnTable,
  type TeamsTable,
  listColumns,
} from "@zoonk/db/teams-tables";
import { type ColumnFilter, type ColumnReads, keepToColumns, openColumns } from "./column-reads";
import {
  type Adding,
  type AnyTable,
  type Changing,
  type Counts,
  type NameOf,
  type OpenDoor,
  type Rules,
  type Saved,
  type Setting,
  type TableOf,
  findName,
  openDoor,
  toCondition,
} from "./open-door";
import { type FindsLooks, openLooks } from "./open-looks";
import { SHOWN, type ShownTable } from "./own-columns";

export type OwnScope = {
  organizationId: string;
  personId: string;
  role: TeamsPerson["role"];
  userId: string;
};

const NAMES = ["id", "name"] as const;

/** The company reads these rows too, so nothing else in them is theirs to change. */
const CHANGED = {
  teamsNotes: ["answerSeenAt"],
  teamsPeople: ["drawnFace", "language", "noticeHash", "noticeReadOn", "timeZone"],
  teamsShownPractices: ["answerSeenAt"],
} as const satisfies { [Name in ShownTable]?: readonly TeamsColumn<Name>[] };

type ChangedTable = keyof typeof CHANGED;
type ChangedColumn<Name extends ChangedTable> = (typeof CHANGED)[Name][number];

type ShownColumn<Name extends ShownTable> = Extract<
  (typeof SHOWN)[Name][number],
  TeamsColumn<Name>
>;

/** What the company reads too is found by a filter: a condition in SQL could name a column that isn't shown. */
type ShownFilter<Name extends ShownTable> = ColumnFilter<Name, ShownColumn<Name>>;

type ChangingShown<Name extends ShownTable> = Saved & {
  where: (filter: ShownFilter<Name>) => Saved;
};

type OwnFilled = "organizationId" | "userId";

/** What they wrote or showed is stamped with who they are at the company, which has no account in it. */
type Sent = { teamsNotes: "fromId"; teamsShownPractices: "personId" };

type Insert = {
  <Table extends TableOf<TeamsOwnTable>>(table: Table): Adding<Table, OwnFilled>;
  <Table extends TableOf<keyof Sent>>(
    table: Table,
  ): Adding<Table, Sent[NameOf<Table>] | "organizationId">;
};

type Update = {
  <Table extends TableOf<TeamsOwnTable>>(table: Table): Setting<Table, OwnFilled>;
  <Table extends TableOf<ChangedTable>>(
    table: Table,
  ): {
    set: (
      values: Pick<NewValues<Table>, Extract<ChangedColumn<NameOf<Table>>, keyof NewValues<Table>>>,
    ) => ChangingShown<NameOf<Table>>;
  };
};

type Delete = {
  <Table extends TableOf<TeamsOwnTable>>(table: Table): Changing<Table>;
  (table: TableOf<"teamsShownPractices">): ChangingShown<"teamsShownPractices">;
};

export type OwnDb = Counts<TeamsOwnTable> &
  FindsLooks & {
    colleagues: ColumnReads<"teamsPeople", (typeof NAMES)[number]>;
    delete: Delete;
    insert: Insert;
    /** Only of whoever gave them something, keeps it, answers about it, leads them or is their buddy. */
    names: ColumnReads<"teamsPeople", (typeof NAMES)[number]>;
    query: { [Name in ShownTable]: ColumnReads<Name, ShownColumn<Name>> } & {
      [Name in TeamsOwnTable]: ColumnReads<Name>;
    };
    update: Update;
  };

type ShownScope = OwnScope & {
  /** No relation leads from the company's tables to a course begun alone, so they come by id. */
  begunIds: readonly string[];
  /** Whoever was taken out and joined again is on the list twice. What's theirs from before is still theirs. */
  everPersonIds: readonly string[];
};

const IS_OPEN = { isOpen: true, state: "ready" } as const;

/** Open to everybody, given to them, or begun: whoever started can finish, whatever became of it since. */
function toTrainings({ begunIds, personId }: Pick<ShownScope, "begunIds" | "personId">) {
  return {
    OR: [IS_OPEN, { works: { personId } }, { id: { in: [...begunIds] } }],
  } satisfies Filter<"teamsTrainings">;
}

/**
 * Each row comes from something of theirs or open to everybody. Whoever writes the company's situations finds
 * every one, to practice it too.
 */
function shownTo({ begunIds, everPersonIds, personId, role }: ShownScope): {
  [Name in ShownTable]: Filter<Name>;
} {
  const everTheirs = { personId: { in: [...everPersonIds] } };
  const isTheirs = { works: { personId } };
  const training = toTrainings({ begunIds, personId });

  return {
    teamsAssignments: isTheirs,
    teamsCompanies: {},
    teamsEditions: { training },
    teamsMessages: { personId },
    teamsNotes: { fromId: personId },
    teamsPeople: { id: personId },
    teamsPoints: { state: { in: ["practiced", "taught"] }, training },
    teamsProofs: everTheirs,
    teamsShownPractices: everTheirs,
    teamsSituations: role === "learns" ? { OR: [IS_OPEN, isTheirs, { trainings: training }] } : {},
    teamsTexts: { OR: [{ kind: "notice" }, { trainings: training }] },
    teamsTrainings: training,
    teamsWorks: { personId },
  };
}

function namesFor({ begunIds, personId }: ShownScope) {
  const training = toTrainings({ begunIds, personId });
  const given = { works: { personId } };

  return {
    OR: [
      { id: personId },
      { gave: given },
      { checks: given },
      { keeps: training },
      { answersFor: training },
      { alsoAnswersFor: training },
      { buddyOf: { id: personId } },
      { groups: { group: { people: { personId } }, leads: true } },
    ],
  } satisfies Filter<"teamsPeople">;
}

const OWN: ReadonlySet<string> = new Set(TEAMS_OWN_TABLES);

function isOwn(table: AnyTable): boolean {
  return OWN.has(findName(table));
}

function listShown(name: string): readonly string[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One of the two lists has every name in `rules`.
  return OWN.has(name) ? listColumns(name as TeamsOwnTable) : SHOWN[name as ShownTable];
}

function refuse(name: string): never {
  throw new TypeError(`Somebody can't change ${name} from their own door.`);
}

/** The condition comes as a filter, and a filter on a column that isn't shown is refused. */
function findBy<Change extends OwnChange>(name: TeamsTable, change: Change): Change {
  const narrow = change.where.bind(change);
  const shown = new Set(listShown(name));

  return Object.assign(change, {
    where: (filter: unknown) => narrow(toCondition(name, keepToColumns(filter, shown))),
  });
}

type OwnChange = ReturnType<OpenDoor["delete"]>;

function openNames(tx: TransactionClient, filter: Filter<"teamsPeople">): OwnDb["names"] {
  const { query } = openDoor(tx, { teamsPeople: { filled: {}, filter } });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `NAMES` are the columns its type names.
  return openColumns(query.teamsPeople, { by: NAMES, shows: NAMES }) as OwnDb["names"];
}

function openRules(scope: ShownScope): Rules {
  const { organizationId, personId, userId } = scope;
  const whose = { organizationId };
  const own = { filled: { organizationId, userId }, filter: { organizationId, userId } };

  const sent: Partial<Record<string, object>> = {
    teamsNotes: { fromId: personId },
    teamsShownPractices: { personId },
  };

  const shown = Object.entries(shownTo(scope)).map(
    ([name, filter]) =>
      [name, { filled: { ...whose, ...sent[name] }, filter: { ...whose, ...filter } }] as const,
  );

  return Object.fromEntries<Rules[TeamsTable]>([
    ...shown,
    ...TEAMS_OWN_TABLES.map((name) => [name, own] as const),
  ]);
}

/**
 * It reads columns alone, so nothing leads from their work to a colleague's. Whoever opens it has checked
 * that they work there.
 */
export function ownDb(
  tx: TransactionClient,
  { begunIds = [], everPersonIds = [], ...person }: OwnScope & Partial<ShownScope>,
): OwnDb {
  const scope = { ...person, begunIds, everPersonIds: [...everPersonIds, person.personId] };
  const { organizationId } = scope;
  const rules = openRules(scope);
  const door = openDoor(tx, rules);

  // What they showed before they left and came back is still in the name they had then, so a change stamps none.
  const shown = openDoor(
    tx,
    Object.fromEntries(
      Object.entries(rules).map(([name, { filter }]) => [name, { filled: {}, filter }]),
    ),
  );

  const own = {
    $count: (table: AnyTable, condition?: SQL) =>
      isOwn(table) ? door.$count(table, condition) : refuse(findName(table)),
    colleagues: openNames(tx, { leftOn: { isNull: true }, organizationId, ...namesFor(scope) }),
    ...openLooks(tx, { organizationId, ...namesFor(scope) }),
    delete: (table: AnyTable) => {
      if (isOwn(table)) {
        return door.delete(table);
      }

      const name = findName(table);
      return name === "teamsShownPractices" ? findBy(name, door.delete(table)) : refuse(name);
    },
    insert: (table: AnyTable) => {
      const name = findName(table);
      const isSent = name === "teamsNotes" || name === "teamsShownPractices";
      return isOwn(table) || isSent ? door.insert(table) : refuse(name);
    },
    names: openNames(tx, { organizationId, ...namesFor(scope) }),
    query: Object.fromEntries(
      Object.entries(door.query).map(([name, reads]) => {
        const columns = listShown(name);
        return [name, openColumns(reads, { by: columns, shows: columns })];
      }),
    ),
    update: (table: AnyTable) => {
      const name = findName(table);

      if (isOwn(table)) {
        return door.update(table);
      }

      const allowed: readonly string[] =
        Object.entries(CHANGED).find(([one]) => one === name)?.[1] ?? refuse(name);

      return {
        set: (values: object) => {
          const theirs = Object.entries(values).filter(([column]) => allowed.includes(column));
          return findBy(name, shown.update(table).set(Object.fromEntries(theirs)));
        },
      };
    },
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each table opens as its type says, and no more.
  return own as unknown as OwnDb;
}
