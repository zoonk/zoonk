import "server-only";
import { type TeamsPerson, type TransactionClient } from "@zoonk/db";
import { databaseSchema } from "@zoonk/db/schema";
import { type TeamsChange, type TeamsColumn, type TeamsOwnModel } from "@zoonk/db/teams-models";
import {
  type TeamsAdds,
  type TeamsWrites,
  type Where,
  openTable,
  toDelegateName,
} from "./door-table";
import { SHOWN, type ShownModel } from "./own-columns";
import { type ScalarReads, type ScalarWhere, openScalarReads } from "./scalar-reads";

export type OwnScope = {
  organizationId: string;
  personId: string;
  role: TeamsPerson["role"];
  userId: string;
};

const NAMES = ["id", "name"] as const;

type OwnFilled = "organizationId" | "userId";

/** The company reads these rows too, so nothing else in them is theirs to change. */
const CHANGED = {
  TeamsNote: ["answerSeenAt"],
  TeamsPerson: ["language", "noticeHash", "noticeReadOn", "timeZone"],
  TeamsShownPractice: ["answerSeenAt"],
} as const satisfies { [Model in ShownModel]?: readonly TeamsColumn<Model>[] };

type ChangedModel = keyof typeof CHANGED;

type OwnChanges<Model extends ChangedModel> = {
  updateMany: (args: {
    data: Pick<
      TeamsChange<Model>,
      Extract<(typeof CHANGED)[Model][number], keyof TeamsChange<Model>>
    >;
    where?: ScalarWhere<Model, ShownColumn<Model>>;
  }) => Promise<{ count: number }>;
};

type OwnTables = {
  [Model in TeamsOwnModel as Uncapitalize<Model>]: ScalarReads<Model> &
    TeamsWrites<Model, OwnFilled>;
};

type ShownColumn<Model extends ShownModel> = Extract<
  (typeof SHOWN)[Model][number],
  TeamsColumn<Model>
>;

type ShownTables = {
  [Model in ShownModel as Uncapitalize<Model>]: ScalarReads<Model, ShownColumn<Model>>;
};

export type OwnDb = OwnTables &
  ShownTables & {
    colleagues: ScalarReads<"TeamsPerson", (typeof NAMES)[number]>;
    /** Only of whoever gave them something, keeps it, answers about it, leads them or is their buddy. */
    names: ScalarReads<"TeamsPerson", (typeof NAMES)[number]>;
    teamsNote: OwnChanges<"TeamsNote"> & TeamsAdds<"TeamsNote", "fromId" | "organizationId">;
    teamsPerson: OwnChanges<"TeamsPerson">;
    teamsShownPractice: OwnChanges<"TeamsShownPractice"> &
      Pick<TeamsWrites<"TeamsShownPractice">, "deleteMany"> &
      TeamsAdds<"TeamsShownPractice", "organizationId" | "personId">;
  };

type ShownScope = OwnScope & {
  /** No relation leads from the company's tables to a course begun alone, so they come by id. */
  begunIds: readonly string[];
  /** Whoever was taken out and joined again is on the list twice. What's theirs from before is still theirs. */
  everPersonIds: readonly string[];
};

/** Open to everybody, given to them, or begun: whoever started can finish, whatever became of it since. */
function toTrainings({ begunIds, personId }: Pick<ShownScope, "begunIds" | "personId">): Where {
  return {
    OR: [
      { isOpen: true, state: "ready" },
      { works: { some: { personId } } },
      { id: { in: [...begunIds] } },
    ],
  };
}

/**
 * Each row comes from something of theirs or open to everybody. Whoever writes the company's situations finds
 * every one, to practice it too.
 */
function shownTo({
  begunIds,
  everPersonIds,
  personId,
  role,
}: ShownScope): Record<ShownModel, Where> {
  const everTheirs = { personId: { in: [...everPersonIds] } };
  const isTheirs = { works: { some: { personId } } };
  const isOpen = { isOpen: true, state: "ready" };
  const training = toTrainings({ begunIds, personId });

  return {
    TeamsAssignment: isTheirs,
    TeamsCompany: {},
    TeamsEdition: { training },
    TeamsMessage: { personId },
    TeamsNote: { fromId: personId },
    TeamsPerson: { id: personId },
    TeamsPoint: { state: { in: ["practiced", "taught"] }, training },
    TeamsProof: everTheirs,
    TeamsShownPractice: everTheirs,
    TeamsSituation:
      role === "learns" ? { OR: [isOpen, isTheirs, { trainings: { some: training } }] } : {},
    TeamsText: { OR: [{ kind: "notice" }, { trainings: { some: training } }] },
    TeamsTraining: training,
    TeamsWork: { personId },
  };
}

function namesFor({ begunIds, personId }: ShownScope): Where {
  const training = toTrainings({ begunIds, personId });
  const given = { works: { some: { personId } } };

  return {
    OR: [
      { id: personId },
      { gave: { some: given } },
      { checks: { some: given } },
      { keeps: { some: training } },
      { answersFor: { some: training } },
      { alsoAnswersFor: { some: training } },
      { buddyOf: { some: { id: personId } } },
      { groups: { some: { group: { people: { some: { personId } } }, leads: true } } },
    ],
  };
}

function columnsOf(model: TeamsOwnModel): string[] {
  const fields = databaseSchema.models.find(({ name }) => name === model)?.fields ?? [];
  return fields.filter(({ kind }) => kind !== "object").map(({ name }) => name);
}

function openOwn<Model extends TeamsOwnModel>(
  tx: TransactionClient,
  { model, organizationId, userId }: { model: Model; organizationId: string; userId: string },
): object {
  const filter = { organizationId, userId };

  return {
    ...openTable({ filled: filter, filter, model, tx }),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The model's own columns, from its schema.
    ...openScalarReads({ columns: columnsOf(model) as TeamsColumn<Model>[], filter, model, tx }),
  };
}

function openShown(
  tx: TransactionClient,
  { model, scope }: { model: ShownModel; scope: ShownScope },
): object {
  const { organizationId } = scope;
  const columns: readonly string[] = SHOWN[model];

  return openScalarReads({
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `SHOWN` lists this model's own columns.
    columns: columns as TeamsColumn<ShownModel>[],
    filter: { organizationId, ...shownTo(scope)[model] },
    model,
    tx,
  });
}

/** From the list itself, so a table added there is never missing here. */
function openEveryShown(tx: TransactionClient, scope: ShownScope): Record<string, object> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its own keys.
  const models = Object.keys(SHOWN) as ShownModel[];

  return Object.fromEntries(
    models.map((model) => [toDelegateName(model), openShown(tx, { model, scope })]),
  );
}

function openChanges(
  tx: TransactionClient,
  { filter, model }: { filter: Where; model: ChangedModel },
): object {
  const allowed: ReadonlySet<string> = new Set(CHANGED[model]);
  const table = openTable({ filled: {}, filter, model, tx });
  const isAllowed = ([column]: [string, unknown]) => allowed.has(column);

  return {
    updateMany: ({ data, where }: { data: object; where?: Where }) =>
      table.updateMany({
        data: Object.fromEntries(Object.entries(data).filter((entry) => isAllowed(entry))),
        where,
      }),
  };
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
  const { organizationId, personId, userId } = scope;
  const own = { organizationId, userId };

  const theirs = { organizationId, personId };
  const everTheirs = { organizationId, personId: { in: scope.everPersonIds } };
  const wrote = { fromId: personId, organizationId };

  const notes = openTable({ filled: wrote, filter: wrote, model: "TeamsNote", tx });

  const practices = openTable({
    filled: theirs,
    filter: everTheirs,
    model: "TeamsShownPractice",
    tx,
  });

  const shown = openEveryShown(tx, scope);

  const tables: Record<string, object> = {
    ...shown,
    colleagues: openScalarReads({
      columns: NAMES,
      filter: { leftOn: null, organizationId, ...namesFor(scope) },
      model: "TeamsPerson",
      tx,
    }),
    names: openScalarReads({
      columns: NAMES,
      filter: { organizationId, ...namesFor(scope) },
      model: "TeamsPerson",
      tx,
    }),
    practiceLine: openOwn(tx, { ...own, model: "PracticeLine" }),
    practiceRun: openOwn(tx, { ...own, model: "PracticeRun" }),
    teamsNote: {
      ...notes,
      ...shown.teamsNote,
      ...openChanges(tx, { filter: wrote, model: "TeamsNote" }),
    },
    teamsOwnAnswer: openOwn(tx, { ...own, model: "TeamsOwnAnswer" }),
    teamsOwnPart: openOwn(tx, { ...own, model: "TeamsOwnPart" }),
    teamsPerson: {
      ...shown.teamsPerson,
      ...openChanges(tx, { filter: { id: personId, organizationId }, model: "TeamsPerson" }),
    },
    teamsSavedLesson: openOwn(tx, { ...own, model: "TeamsSavedLesson" }),
    teamsShownPractice: {
      ...practices,
      ...shown.teamsShownPractice,
      ...openChanges(tx, { filter: everTheirs, model: "TeamsShownPractice" }),
    },
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One table for each model, with what its type names.
  return tables as OwnDb;
}
