import "server-only";
import { listSchoolColumns } from "@zoonk/db/school-models";
import { LEFT_OUT, toHeader } from "./read-tables";
import {
  KEPT_BACK,
  RECORD_TABLES,
  type RecordFile,
  type RecordTable,
  SKILLS_FILE,
} from "./record-tables";
import { SKILL_COLUMNS } from "./taken-skills";

/** What's in a column, in kinds somebody who never saw a database knows. */
export const COLUMN_TYPES = [
  "day",
  "id",
  "list",
  "moment",
  "number",
  "parts",
  "text",
  "yesNo",
] as const;
export type ColumnType = (typeof COLUMN_TYPES)[number];

export type FileGuide = {
  columns: {
    name: string;
    /** The file whose `id` it holds. Null for what isn't an id, or whose it is isn't in the download. */
    pointsTo: RecordFile | null;
    type: ColumnType;
  }[];
  name: RecordFile;
};

const SQL_TYPES: readonly (readonly [RegExp, ColumnType])[] = [
  [/^uuid$/u, "id"],
  [/^boolean$/u, "yesNo"],
  [/^date$/u, "day"],
  [/^timestamp/u, "moment"],
  [/^jsonb?$/u, "parts"],
  [/^(?:bigint|double|integer|numeric|real|smallint)/u, "number"],
];

/** Anything else, one of a few words included, is text. */
const toType = (sqlType: string): ColumnType =>
  SQL_TYPES.find(([shape]) => shape.test(sqlType))?.[1] ?? "text";

const isRecordTable = (name: string): name is RecordTable =>
  RECORD_TABLES.some((one) => one === name);

/** Ids kept as plain ones, which the tables' own links say nothing of. */
const PLAIN_IDS: Readonly<Record<string, RecordFile>> = {
  actorId: "school_people",
  assignmentId: "assignments",
  childIds: "school_people",
  classId: "school_classes",
  enrollmentIds: "enrollments",
  itemId: "curriculum_items",
  itemIds: "curriculum_items",
  ownerId: "school_people",
  personId: "school_people",
  planId: "teaching_plans",
  roundTestId: "round_tests",
  seenPlanId: "teaching_plans",
  skillId: SKILLS_FILE,
  taughtItemIds: "curriculum_items",
};

/** Whoever did something: who gave it, marked it or wrote it. */
const BY_SOMEBODY = "ById";

/** Here it's a question of our own bank, which is nobody's record. */
const isOfOurs = (table: RecordTable, key: string) => table === "work_answers" && key === "itemId";

function findFile({
  key,
  linksTo,
  table,
}: {
  key: string;
  linksTo: string | null;
  table: RecordTable;
}): RecordFile | null {
  if (isOfOurs(table, key)) {
    return null;
  }

  const linked = linksTo && isRecordTable(linksTo) ? linksTo : null;
  return linked ?? PLAIN_IDS[key] ?? (key.endsWith(BY_SOMEBODY) ? "school_people" : null);
}

function describe(table: RecordTable): FileGuide {
  const kept = new Set([...LEFT_OUT, ...(KEPT_BACK[table] ?? [])]);

  return {
    columns: listSchoolColumns({ table })
      .filter(({ name }) => !kept.has(name))
      .flatMap(({ isList, linksTo, name: key, sqlType }) => {
        const [name = key, ...beside] = toHeader([key]);

        return [
          {
            name,
            pointsTo: findFile({ key, linksTo, table }),
            type: isList ? ("list" as const) : toType(sqlType),
          },
          // The name beside an id, so a row reads by itself.
          ...beside.map((other) => ({ name: other, pointsTo: null, type: "text" as const })),
        ];
      }),
    name: table,
  };
}

/** Every file of tables a school's download may have, read from the tables' own definitions. */
export function describeFiles(): FileGuide[] {
  return [
    ...RECORD_TABLES.map((table) => describe(table)),
    {
      columns: SKILL_COLUMNS.map((name) => ({
        name,
        pointsTo: null,
        type: name === "id" ? ("id" as const) : ("text" as const),
      })),
      name: SKILLS_FILE,
    },
  ];
}
