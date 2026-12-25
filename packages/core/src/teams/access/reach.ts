import { databaseSchema } from "@zoonk/db/schema";
import { type TeamsCompanyModel, isTeamsCompanyModel } from "@zoonk/db/teams-models";
import { type Where, and } from "./door-table";

export type TeamsReach =
  | {
      /** The rows their people had before they left and joined again. */
      earlierIds: readonly string[];
      groupIds: readonly string[];
      kind: "teams";
      personIds: readonly string[];
    }
  | { kind: "everyone" }
  | { kind: "nobody" };

export type ReachScope = { personId: string; reach: TeamsReach };

type Within = {
  earlierIds: string[];
  groupIds: string[];
  isLead: boolean;
  me: string;
  personIds: string[];
};

const NONE: Where = { organizationId: { in: [] } };

const byPerson = ({ personIds }: Within): Where => ({ personId: { in: personIds } });

/** For whoever doesn't reach everybody. Null: the table is about the company, not its people. */
const CUTS: Record<TeamsCompanyModel, ((within: Within) => Where | null) | null> = {
  TeamsAssignment: null,
  TeamsAssignmentTarget: (within) => ({ OR: [{ personId: null }, byPerson(within)] }),
  TeamsCompany: null,
  TeamsEdition: null,
  // Whoever leads some teams isn't shown the others half empty.
  TeamsGroup: ({ groupIds, isLead }) => (isLead ? { id: { in: groupIds } } : null),
  TeamsGroupPerson: byPerson,
  TeamsHistory: () => NONE,
  TeamsImport: () => NONE,
  TeamsLink: null,
  TeamsMessage: byPerson,
  TeamsNote: ({ me }) => ({ toId: me }),
  TeamsPath: null,
  TeamsPerson: ({ personIds }) => ({ id: { in: personIds } }),
  TeamsPoint: null,
  TeamsProof: ({ earlierIds, personIds }) => ({ personId: { in: [...personIds, ...earlierIds] } }),
  TeamsProposal: null,
  TeamsShownPractice: ({ me }) => ({ toId: me }),
  TeamsSituation: null,
  TeamsStay: byPerson,
  TeamsText: null,
  TeamsTopics: ({ groupIds }) => ({ OR: [{ groupId: null }, { groupId: { in: groupIds } }] }),
  TeamsTraining: null,
  TeamsWork: byPerson,
};

export function cutFor(
  model: TeamsCompanyModel,
  { personId: me, reach }: ReachScope,
): Where | null {
  // A practice is shown to one person, whoever else runs the company.
  if (model === "TeamsShownPractice") {
    return { toId: me };
  }

  if (reach.kind === "everyone") {
    // A question goes to the one who was picked: it may be about whoever runs the company.
    return model === "TeamsNote" ? { OR: [{ kind: { not: "question" } }, { toId: me }] } : null;
  }

  const isLead = reach.kind === "teams";
  const earlierIds = isLead ? [...reach.earlierIds] : [];
  const groupIds = isLead ? [...reach.groupIds] : [];
  const personIds = isLead ? [...reach.personIds] : [];

  return CUTS[model]?.({ earlierIds, groupIds, isLead, me, personIds }) ?? null;
}

type Relation = { isAbout: boolean; isList: boolean; model: TeamsCompanyModel };

const ABOUT_A_PERSON: ReadonlySet<string> = new Set<TeamsCompanyModel>([
  "TeamsAssignmentTarget",
  "TeamsGroupPerson",
  "TeamsMessage",
  "TeamsStay",
  "TeamsWork",
]);

const RELATIONS: ReadonlyMap<string, ReadonlyMap<string, Relation>> = new Map(
  databaseSchema.models
    .filter(({ name }) => isTeamsCompanyModel(name))
    .map(({ fields, name }) => [
      name,
      new Map(
        fields.flatMap((field) =>
          field.kind === "object" && isTeamsCompanyModel(field.type)
            ? [
                [
                  field.name,
                  {
                    isAbout: field.name === "person" && ABOUT_A_PERSON.has(name),
                    isList: field.isList,
                    model: field.type,
                  },
                ] as const,
              ]
            : [],
        ),
      ),
    ]),
);

type Args = Record<string, unknown> & { where?: Where };

function isArgs(value: unknown): value is Args {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const NAME_COLUMNS = new Set(["id", "name"]);

/**
 * For a row somebody may not reach, such as whoever keeps a course, another team, or the list a person came
 * in with: a name and no more, since a condition can't be put on it.
 */
function asName(asked: unknown): unknown {
  const columns = isArgs(asked) && isArgs(asked.select) ? Object.keys(asked.select) : [];

  if (columns.length === 0 || columns.some((column) => !NAME_COLUMNS.has(column))) {
    throw new TypeError("Outside their reach, ask for an `id` and a `name` alone.");
  }

  return asked;
}

function cutRelation({
  asked,
  relation: { isAbout, isList, model },
  scope,
}: {
  asked: unknown;
  relation: Relation;
  scope: ReachScope;
}): unknown {
  // Whoever wrote one may have left their name off, which only the table itself knows how to hide.
  if (model === "TeamsNote") {
    throw new TypeError("Read notes from `teamsNote`, which keeps a name that was left off.");
  }

  const cut = cutFor(model, scope);

  if (cut && !isList && !isAbout) {
    return asName(asked);
  }

  const args = cutNested({ args: asked, model, scope });

  if (!isList || !cut) {
    return args;
  }

  return isArgs(args) ? { ...args, where: and(cut, args.where) } : { where: cut };
}

function cutNested({
  args,
  model,
  scope,
}: {
  args: unknown;
  model: TeamsCompanyModel;
  scope: ReachScope;
}): unknown {
  if (!isArgs(args)) {
    return args;
  }

  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => [
      key,
      key === "include" || key === "select" ? cutColumns({ asked: value, model, scope }) : value,
    ]),
  );
}

function cutColumns({
  asked,
  model,
  scope,
}: {
  asked: unknown;
  model: TeamsCompanyModel;
  scope: ReachScope;
}): unknown {
  if (!isArgs(asked)) {
    return asked;
  }

  const cutOne = ([key, value]: [string, unknown]): [string, unknown] => {
    if (key === "_count") {
      return [key, cutCount({ asked: value, model, scope })];
    }

    const relation = RELATIONS.get(model)?.get(key);
    return [key, relation && value ? cutRelation({ asked: value, relation, scope }) : value];
  };

  return Object.fromEntries(Object.entries(asked).map((entry) => cutOne(entry)));
}

function cutCount({
  asked,
  model,
  scope,
}: {
  asked: unknown;
  model: TeamsCompanyModel;
  scope: ReachScope;
}): unknown {
  if (!isArgs(asked) || !isArgs(asked.select)) {
    throw new TypeError("Name what `_count` counts.");
  }

  return { select: cutColumns({ asked: asked.select, model, scope }) };
}

/** Rows a read brings along from other tables are cut to the same people as if each were asked for alone. */
export function cutReads(model: TeamsCompanyModel, scope: ReachScope) {
  return (args: Args): Args => {
    const cut = cutNested({ args, model, scope });
    return isArgs(cut) ? cut : args;
  };
}
