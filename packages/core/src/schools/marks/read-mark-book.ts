import "server-only";
import { type TermResult } from "@zoonk/db";
import { YEAR_ENDED } from "../access/school-day";
import { toDay } from "../day/day-date";
import { getMainGrade } from "../day/read-class";
import { type ShownName, nameClassmates, sortClassmates } from "../day/shown-name";
import { type Scale } from "../places/place-schema";
import { findSchoolPlace } from "../schools/school-place";
import { findScale, readCell } from "./book-cell";
import { type BookAsked, type BookRows, readBookRows } from "./book-rows";
import {
  type BookTerm,
  type TermPlace,
  closedTermSchema,
  readRecovery,
  readTerm,
} from "./book-term";
import { type Cell, NOT_OWED } from "./cell";
import { toBookColumn } from "./mark-columns";

export type BookStudent = {
  enrollmentId: string;
  gradeKey: string;
  /** Their last day here has passed. Their row stays until the year is closed. */
  hasLeft: boolean;
  name: ShownName;
  number: number | null;
  personId: string;
  scale: Scale | null;
};

/** Everyone who was in the class, in the school's order. Someone who left and came back has one row. */
function listStudents({
  now,
  rows: { places, rules, toDayHere },
  school,
}: Pick<BookAsked, "now" | "school"> & { rows: BookRows }): BookStudent[] {
  const { languages, rollOrder } = findSchoolPlace(school);
  const latest = [...new Map(places.map((place) => [place.personId, place])).values()];
  const nameOf = nameClassmates(latest.map(({ number, person }) => ({ ...person, number })));
  const today = toDayHere(now);

  return sortClassmates({ language: languages[0] ?? "en", order: rollOrder, students: latest }).map(
    (place) => ({
      enrollmentId: place.id,
      gradeKey: place.gradeKey,
      hasLeft: place.endsOn !== null && place.endsOn < today && place.whyEnded !== YEAR_ENDED,
      name: nameOf({ ...place.person, number: place.number }),
      number: place.number,
      personId: place.person.id,
      scale: findScale(rules, place),
    }),
  );
}

/**
 * A class's marks, worked out as they stand: what each column holds, what each term adds up to and what was
 * closed. Someone who changed class in the year has the marks of both, and someone who left keeps theirs.
 */
export async function readMarkBook(asked: BookAsked) {
  const rows = await readBookRows(asked);
  const { classId, columns, places, placesOf, resultOf, rules, subjects, year } = rows;
  // A class's page asks for each term several times: for its table, its year and its report cards.
  const terms = new Map<string, BookTerm>();

  /** What the work and whoever typed say now, whatever was closed. */
  const readLiveCell = (enrollmentId: string, columnId: string): Cell | null => {
    const place = places.find(({ id }) => id === enrollmentId);
    const column = columns.find(({ id }) => id === columnId);
    return place && column ? readCell({ column, place, rows }) : null;
  };

  return {
    /** In a closed term, the mark it was closed with. */
    cellOf: (enrollmentId: string, columnId: string): Cell | null => {
      const column = columns.find(({ id }) => id === columnId);

      const closed =
        column && !column.isRecovery
          ? resultOf.get(`${enrollmentId}:${column.classSubjectId}:${column.termKey}`)
          : undefined;

      return closed?.closedAt
        ? (closedTermSchema.parse(closed.calculated).cells[columnId] ?? NOT_OWED)
        : readLiveCell(enrollmentId, columnId);
    },
    classId,
    classIds: [classId, ...rows.otherClassIds],
    className: rows.name,
    columns: columns
      .filter((column) => column.classId === classId)
      .map((column) => toBookColumn(column)),
    enrollmentsOf: (personId: string) => (placesOf.get(personId) ?? []).map(({ id }) => id),
    grade: getMainGrade(rows.row),
    liveCellOf: readLiveCell,
    recoveryOf: (personId: string, subjectKey: string): Cell | null =>
      readRecovery({ personId, rows, subjectKey }),
    rules,
    /** The row that keeps a term of this very class, before or after it's closed. */
    savedOf: ({
      enrollmentId,
      subjectKey,
      termKey,
    }: TermPlace & { enrollmentId: string }): TermResult | null => {
      const subject = subjects.find(({ key }) => key === subjectKey);
      return resultOf.get(`${enrollmentId}:${subject?.id}:${termKey}`) ?? null;
    },
    students: listStudents({ now: asked.now, rows, school: asked.school }),
    subjects,
    termOf: (personId: string, place: TermPlace): BookTerm => {
      const key = `${personId}:${place.subjectKey}:${place.termKey}`;
      const term = terms.get(key) ?? readTerm({ personId, rows, ...place });
      terms.set(key, term);
      return term;
    },
    today: toDay(rows.toDayHere(asked.now)),
    year: { id: year.id, name: year.name, state: year.state },
  };
}

export type MarkBook = Awaited<ReturnType<typeof readMarkBook>>;
