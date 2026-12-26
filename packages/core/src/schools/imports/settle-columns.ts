import { type GradeName, readGrades } from "../places/read-grades";
import { type ListTable, type TableColumn } from "./find-tables";
import { type HeadingMeaning, type HeadingPerson } from "./heading-words";
import { saysTheyLeft } from "./role-words";

/** What a teacher or a parent is known by here. The rest of a parent's papers isn't ours to keep. */
const ABOUT_PARENTS = new Set<HeadingMeaning | undefined>([
  "email",
  "familyName",
  "givenName",
  "language",
  "name",
  "nameFamilyFirst",
  "phone",
  "relation",
]);

const NAMES = new Set<HeadingMeaning | undefined>([
  "familyName",
  "givenName",
  "name",
  "nameFamilyFirst",
]);

/** More children than this in one list, and a "guardian" is the form's teacher. */
const MOST_CHILDREN = 12;
const FEWEST_READ = 0.5;

function has(columns: TableColumn[], of: HeadingPerson, whats: HeadingMeaning[]): boolean {
  return columns.some(
    ({ meaning }) => meaning && meaning.of === of && whats.includes(meaning.what),
  );
}

function isStaffTable({ columns, isStaff }: ListTable): boolean {
  const isAboutStudents =
    columns.some(({ meaning }) => ["father", "guardian", "mother"].includes(meaning?.of ?? "")) ||
    has(columns, "person", ["rollNumber", "grade"]);

  if (isAboutStudents) {
    return false;
  }

  const namesTeachers =
    has(columns, "teacher", ["name"]) && !has(columns, "person", ["name", "givenName"]);

  return isStaff || namesTeachers || has(columns, "person", ["role", "subject"]);
}

const MOST_STATES = 8;

/** Whatever it's called, a column that says who left has to be read, or they'd come back. */
function saysWhoLeft(values: string[]): boolean {
  return (
    new Set(values).size <= MOST_STATES &&
    values.some(
      (value) => !/\d/u.test(value) && value.split(" ").length <= 3 && saysTheyLeft(value),
    )
  );
}

function readStatus(table: ListTable): ListTable {
  return {
    ...table,
    columns: table.columns.map((column) =>
      column.meaning || !saysWhoLeft(getValues(table, column.index))
        ? column
        : { ...column, meaning: { nth: 1, of: "person", what: "status" } },
    ),
  };
}

function getValues(table: ListTable, index: number): string[] {
  return table.rows.map(({ cells }) => cells[index] ?? "").filter(Boolean);
}

/** A column that says one thing on top and holds another, such as "Course" with a stage's name. */
function holdsWhatItSays({
  column,
  grades,
  table,
}: {
  column: TableColumn;
  grades: GradeName[];
  table: ListTable;
}): boolean {
  const values = getValues(table, column.index);

  if (column.meaning?.what === "grade") {
    const read = values.filter((typed) => readGrades({ grades, typed }));
    return read.length >= values.length * FEWEST_READ;
  }

  if (
    column.meaning?.of === "guardian" &&
    ["name", "nameFamilyFirst"].includes(column.meaning.what)
  ) {
    const counts = Map.groupBy(values, (value) => value);
    return [...counts.values()].every((same) => same.length <= MOST_CHILDREN);
  }

  return true;
}

/** "Name" next to "Surname" is only the first name, and "Name" next to "Vorname" only the last. */
function settleName(columns: TableColumn[], { meaning }: TableColumn): HeadingMeaning | undefined {
  if (meaning?.what !== "name") {
    return meaning?.what;
  }

  const beside = new Set(
    columns.flatMap((column) =>
      column.meaning && column.meaning.of === meaning.of && column.meaning.nth === meaning.nth
        ? [column.meaning.what]
        : [],
    ),
  );

  const [hasFamily, hasGiven] = [beside.has("familyName"), beside.has("givenName")];

  if (hasFamily === hasGiven) {
    return "name";
  }

  return hasFamily ? "givenName" : "familyName";
}

/** "No." right after "Street" is the house's, and not the student's place in the class. */
function isHouseNumber(columns: TableColumn[], { index, meaning }: TableColumn): boolean {
  const before = columns.find((column) => column.index === index - 1)?.meaning;

  return (
    meaning?.of === "person" &&
    meaning.what === "rollNumber" &&
    before?.of === "person" &&
    before.what === "address"
  );
}

export type SettledTable = ListTable & {
  /** Headings we found no use for, as the school wrote them. */
  leftOut: string[];
};

/** Looks at each table whole: who its people are, and which of its columns we bring. */
export function settleColumns({
  grades,
  table: read,
}: {
  grades: GradeName[];
  table: ListTable;
}): SettledTable {
  const table = readStatus(read);
  const isStaff = isStaffTable(table);

  const columns = table.columns.map((column): TableColumn => {
    const { meaning } = column;
    const of = isStaff && meaning?.of === "teacher" ? "person" : meaning?.of;

    const what = isHouseNumber(table.columns, column)
      ? "address"
      : settleName(table.columns, column);

    const isParent = of !== "person" && of !== "teacher" && ABOUT_PARENTS.has(what);
    // Who teaches a class isn't brought from its children's list, and tells one "Red" from another.
    const isTheirTeacher = of === "teacher" && NAMES.has(what);
    // Where the staff live isn't ours to keep.
    const isOwn = of === "person" && !(isStaff && what === "address");
    const isOurs = isOwn || (!isStaff && (isParent || isTheirTeacher));

    return {
      ...column,
      meaning:
        meaning && of && what && isOurs && holdsWhatItSays({ column, grades, table })
          ? { ...meaning, of, what }
          : null,
    };
  });

  const leftOut = columns.filter(
    ({ heading, index, meaning }) =>
      heading && (!meaning || meaning.of === "teacher") && getValues(table, index).length > 0,
  );

  return {
    ...table,
    columns,
    isStaff,
    leftOut: [...new Set(leftOut.map(({ heading }) => heading))],
  };
}
