import { type Filter } from "@zoonk/db";
import { relations } from "@zoonk/db/tables/relations";
import { type TeamsCompanyTable, isTeamsCompanyTable } from "@zoonk/db/teams-tables";
import { isPlain } from "./matching";
import { type Args, both } from "./open-door";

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

const NONE = { organizationId: { in: [] } };

const byPerson = ({ personIds }: Within) => ({ personId: { in: personIds } });

/** For whoever doesn't reach everybody. Null: the table is about the company, not its people. */
const CUTS: { [Name in TeamsCompanyTable]: ((within: Within) => Filter<Name> | null) | null } = {
  teamsAssignmentTargets: (within) => ({ OR: [{ personId: { isNull: true } }, byPerson(within)] }),
  teamsAssignments: null,
  teamsCompanies: null,
  teamsEditions: null,
  teamsGroupPeople: byPerson,
  // Whoever leads some teams isn't shown the others half empty.
  teamsGroups: ({ groupIds, isLead }) => (isLead ? { id: { in: groupIds } } : null),
  teamsHistories: () => NONE,
  teamsImports: () => NONE,
  teamsLinks: null,
  teamsMessages: byPerson,
  teamsNotes: ({ me }) => ({ toId: me }),
  teamsPaths: null,
  teamsPeople: ({ personIds }) => ({ id: { in: personIds } }),
  teamsPoints: null,
  teamsProofs: ({ earlierIds, personIds }) => ({ personId: { in: [...personIds, ...earlierIds] } }),
  teamsProposals: null,
  teamsShownPractices: ({ me }) => ({ toId: me }),
  teamsSituations: null,
  teamsStays: byPerson,
  teamsTexts: null,
  teamsTopics: ({ groupIds }) => ({
    OR: [{ groupId: { isNull: true } }, { groupId: { in: groupIds } }],
  }),
  teamsTrainings: null,
  teamsWorks: byPerson,
};

export function cutFor(
  name: TeamsCompanyTable,
  { personId: me, reach }: ReachScope,
): object | null {
  // A practice is shown to one person, whoever else runs the company.
  if (name === "teamsShownPractices") {
    return { toId: me };
  }

  if (reach.kind === "everyone") {
    // A question goes to the one who was picked: it may be about whoever runs the company.
    return name === "teamsNotes" ? { OR: [{ kind: { ne: "question" } }, { toId: me }] } : null;
  }

  const isLead = reach.kind === "teams";
  const earlierIds = isLead ? [...reach.earlierIds] : [];
  const groupIds = isLead ? [...reach.groupIds] : [];
  const personIds = isLead ? [...reach.personIds] : [];

  return CUTS[name]?.({ earlierIds, groupIds, isLead, me, personIds }) ?? null;
}

const ABOUT_A_PERSON: ReadonlySet<string> = new Set<TeamsCompanyTable>([
  "teamsAssignmentTargets",
  "teamsGroupPeople",
  "teamsMessages",
  "teamsStays",
  "teamsWorks",
]);

const NAME_COLUMNS = new Set(["id", "name"]);

function toArgs(asked: unknown): Args {
  return isPlain(asked) ? asked : {};
}

/**
 * For a row somebody may not reach, such as whoever keeps a course, another team, or the list a person came
 * in with: a name and no more, since a condition can't be put on it.
 */
function keepName(asked: unknown): Args {
  const { columns, ...others } = toArgs(asked);
  const picked = Object.entries(toArgs(columns));

  // `false` leaves a column out and shows every other one.
  if (
    picked.length === 0 ||
    picked.some(([column, isPicked]) => isPicked !== true || !NAME_COLUMNS.has(column)) ||
    Object.keys(others).length > 0
  ) {
    throw new TypeError("Outside their reach, ask for an `id` and a `name` alone.");
  }

  return { columns };
}

type Relation = { relationType: "many" | "one"; targetTableName: string };

function cutRelation({
  asked,
  key,
  name,
  scope,
}: {
  asked: unknown;
  key: string;
  name: TeamsCompanyTable;
  scope: ReachScope;
}): Args {
  const relation = new Map(Object.entries<Relation>(relations[name].relations)).get(key);
  const target = relation?.targetTableName;

  if (!relation || target === undefined || !isTeamsCompanyTable(target)) {
    throw new TypeError(`Nothing of the company's is called ${key} there.`);
  }

  // Whoever wrote one may have left their name off, which only the table itself knows how to hide.
  if (target === "teamsNotes") {
    throw new TypeError("Read notes from `teamsNotes`, which keeps a name that was left off.");
  }

  const cut = cutFor(target, scope);
  const isList = relation.relationType === "many";
  const isAbout = key === "person" && ABOUT_A_PERSON.has(name);

  if (cut && !isList && !isAbout) {
    return keepName(asked);
  }

  const args = cutReads(target, scope)(toArgs(asked));
  return isList && cut ? { ...args, where: both(cut, args.where) } : args;
}

/**
 * Rows a read brings along from other tables are cut to the same people as if each were asked for alone. SQL of
 * its own could read past that, so a read takes none.
 */
export function cutReads(name: TeamsCompanyTable, scope: ReachScope) {
  return (args: Args): Args => {
    if (args.extras !== undefined) {
      throw new TypeError("`extras` reads past whoever this person reaches. Ask for columns.");
    }

    refuseRaw(args.where);

    return isPlain(args.with)
      ? {
          ...args,
          with: Object.fromEntries(
            Object.entries(args.with)
              .filter(([, asked]) => asked)
              .map(([key, asked]) => [key, cutRelation({ asked, key, name, scope })]),
          ),
        }
      : args;
  };
}

function refuseRaw(where: unknown): void {
  if (Array.isArray(where)) {
    where.forEach((one) => refuseRaw(one));
  } else if (isPlain(where)) {
    if ("RAW" in where) {
      throw new TypeError("`RAW` reads past whoever this person reaches. Ask by columns.");
    }

    Object.values(where).forEach((one) => refuseRaw(one));
  }
}
