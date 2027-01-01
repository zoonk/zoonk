import { normalizeString } from "@zoonk/utils/string";
import { MAX_HOME_ADDRESS } from "../people/home-address";
import { type TableRow } from "./find-tables";
import { HEADING_WORDS, type HeadingMeaning } from "./heading-words";
import {
  type ListAdult,
  type ListContact,
  type ListStaff,
  type ListStudent,
  type RowDoubt,
  type RowProblem,
} from "./list-contract";
import {
  type ReadContext,
  type Reader,
  isBlank,
  readContactCells,
  readNameCells,
  toReader,
} from "./read-cells";
import { readEmails } from "./read-contacts";
import { type DayOrder, findDayOrder, readBirthDate } from "./read-dates";
import { LINE_MARK, type PersonName } from "./read-person-name";
import { hasLostLetter } from "./repair-text";
import { readRole, saysTheyLeft } from "./role-words";
import { type SettledTable } from "./settle-columns";

const LISTED = /\s*[,;/\n]\s*|\s+(?:e|y|and|und|et)\s+/iu;
const FULL_ROW = 3;
const MOST = 0.8;
const FEWEST_ROWS = 5;

/** A class as the line said it, for the caller to match with the others. */
export type SaidClass = { gradeText: string; shiftText: string; text: string };

type ReadStudent = Omit<ListStudent, "adults" | "classKeys" | "grades"> & {
  /** Emails that may be theirs or their family's: the heading only says "Email". */
  unsaid: string[];
};

export type ReadRow = {
  adults: { adult: ListAdult; relation: string }[];
  classes: SaidClass[];
  staff: (Omit<ListStaff, "teaches"> & { subjects: string[] }) | null;
  student: ReadStudent | null;
  /** Of the class, as the line says it. It only tells one class from another. */
  teacher: string;
};

export type ReadPeople = {
  doubts: RowDoubt[];
  /** Lines of people the old system still lists after they left. */
  left: number;
  rows: ReadRow[];
  /** Phones nobody could call, as written. */
  unreadPhones: string[];
};

const TEACHER_NAMES = ["name", "nameFamilyFirst", "givenName", "familyName"] as const;
const PARENTS = ["mother", "father", "guardian"] as const;

/** "Mom" and "Mãe" are the same to us. What we have no word for, such as "Avó", stays as written. */
function readRelation(text: string): string {
  const known = HEADING_WORDS.get(normalizeString(text).replaceAll("ı", "i"));
  return known === "mother" || known === "father" || known === "guardian" ? known : text;
}

function readAdults({ context, read, row, table }: Line) {
  return PARENTS.flatMap((of) => {
    const places = new Set(
      table.columns.flatMap(({ meaning }) => (meaning?.of === of ? [meaning.nth] : [])),
    );

    return [...places].map((nth) => {
      const { names } = readNameCells({ context, nth, of, read });
      const { contacts, unread } = readContactCells({ context, nth, of, read });
      const relation = readRelation(read({ nth, of, what: "relation" })[0] ?? of);

      return {
        // Two names in one cell share its phone, and nobody knows whose it is.
        adults: names.map((name, index) => ({
          adult: {
            ...name,
            contacts: index === 0 ? contacts : [],
            id: `${row.id}:${of}${nth}.${index}`,
            languages: read({ nth, of, what: "language" }),
            rows: [row.id],
          },
          relation,
        })),
        contacts: names.length > 0 ? [] : contacts,
        unread,
      };
    });
  });
}

function countFilled({ cells }: TableRow): number {
  return new Set(cells.filter(Boolean)).size;
}

function readClasses({ read, row }: Line): SaidClass[] {
  const get = (what: HeadingMeaning) => read({ of: "person", what }).join(" ");
  const said = { gradeText: get("grade"), shiftText: get("shift") };
  const text = get("class") || row.classText;
  return text || said.gradeText ? [{ ...said, text }] : [];
}

/**
 * A line nobody meant as a person: "Page 1 of 3", "Printed on 10/02/2026", a line of signatures. "Sofia2007" beside a
 * class is somebody, whose name is asked for.
 */
function isNote({ read, row }: Line, text: string): boolean {
  const name = text.replace(LINE_MARK, "");
  const hasClass = read({ of: "person", what: "class" }).some(Boolean);
  return countFilled(row) <= 2 && (!name || (/\d|_{3}/u.test(name) && !hasClass));
}

function findProblem({
  birthText,
  birthDate,
  filled,
  hasName,
  isFullTable,
  nameText,
}: {
  birthDate: string | null;
  birthText: string;
  filled: number;
  hasName: boolean;
  isFullTable: boolean;
  nameText: string;
}): RowProblem | null {
  if (!hasName || /\d{3}/u.test(nameText)) {
    return "name";
  }

  if (hasLostLetter(nameText)) {
    return "letter";
  }

  if (birthText && !birthDate) {
    return "birthDate";
  }

  return isFullTable && filled === 1 ? "short" : null;
}

type Line = { context: ReadContext; read: Reader; row: TableRow; table: SettledTable };

function readBirth({ context, order, read, row }: Line & { order: DayOrder | "mixed" }) {
  const text = read({ of: "person", what: "birthDate" }).join(" ");
  const answer = context.answers.rows[row.id]?.birthDate;

  return answer === undefined
    ? { birthDate: readBirthDate({ order, text, today: context.today }), text }
    : { birthDate: answer, text: "" };
}

function readName(line: Line) {
  const fixed = line.context.answers.rows[line.row.id]?.name;
  const read: Reader = ({ what }) => (what === "name" && fixed ? [fixed] : []);
  return readNameCells({ context: line.context, of: "person", read: fixed ? read : line.read });
}

function saysLineLeft({ read }: Line, name: string): boolean {
  const note = /\((?<note>[^()]*)\)/u.exec(name)?.groups?.note ?? "";
  return saysTheyLeft(read({ of: "person", what: "status" }).join(" ")) || saysTheyLeft(note);
}

function readNumbers({ row, table }: Line): { label: string; value: string }[] {
  return table.columns.flatMap(({ heading, index, meaning }) => {
    const value = (row.cells[index] ?? "").trim();
    const isNumber = meaning?.of === "person" && meaning.what === "officialNumber";
    return isNumber && !isBlank(value) ? [{ label: heading, value }] : [];
  });
}

function readOwn(line: Line, name: PersonName) {
  const { read, row } = line;

  return {
    ...name,
    calledName: read({ of: "person", what: "calledName" }).join(" ") || name.calledName,
    id: row.id,
    languages: read({ of: "person", what: "language" }),
    numbers: readNumbers(line),
    rows: [row.id],
  };
}

function readStaffLine(line: Line, name: PersonName): { row: ReadRow; unread: string[] } {
  const { context, read } = line;
  const { contacts, unread } = readContactCells({ context, of: "person", read });
  const roleText = read({ of: "person", what: "role" }).join(" ");
  const role = readRole(roleText);

  const list = (what: HeadingMeaning) =>
    read({ of: "person", what }).flatMap((text) => text.split(LISTED));

  return {
    row: {
      adults: [],
      classes: list("class").map((text) => ({ gradeText: "", shiftText: "", text })),
      staff: {
        ...readOwn(line, name),
        birthDate: null,
        contacts,
        role: role === "student" ? null : role,
        roleText: role ? null : roleText || null,
        subjects: list("subject"),
      },
      student: null,
      teacher: "",
    },
    unread,
  };
}

function readStudentLine(
  line: Line,
  { birthDate, name }: { birthDate: string | null; name: PersonName },
): { row: ReadRow; unread: string[] } {
  const { context, read } = line;
  const own = readContactCells({ context, isNamed: false, of: "person", read });
  const areTheirs = context.answers.emails === "students";

  const isTheirs = ({ channel }: ListContact) => areTheirs && channel === "email";

  const named = read({ isNamed: true, of: "person", what: "email" }).flatMap((text) =>
    readEmails(text),
  );

  const emails = [...named, ...own.contacts.filter((contact) => isTheirs(contact))];
  const parents = readAdults(line);
  const adults = parents.flatMap((entry) => entry.adults);
  const home = own.contacts.filter((contact) => !isTheirs(contact));
  const loose = [...home, ...parents.flatMap(({ contacts }) => contacts)];
  // A phone in a list of children is their home's.
  const reachable = adults.find(({ adult }) => adult.contacts.length === 0);
  const rollNumber = read({ of: "person", what: "rollNumber" }).join(" ");

  return {
    row: {
      adults: adults.map((entry) =>
        entry === reachable ? { ...entry, adult: { ...entry.adult, contacts: loose } } : entry,
      ),
      classes: readClasses(line),
      staff: null,
      student: {
        ...readOwn(line, name),
        birthDate,
        contacts: reachable ? [] : loose,
        emails: [...new Set(emails.map(({ address }) => address))],
        homeAddress:
          read({ of: "person", what: "address" }).join(", ").slice(0, MAX_HOME_ADDRESS) || null,
        rollNumber: /^\d{1,3}$/u.test(rollNumber) ? Number(rollNumber) : null,
        unsaid: home.flatMap(({ address, channel }) => (channel === "email" ? [address] : [])),
      },
      teacher: TEACHER_NAMES.flatMap((what) => read({ of: "teacher", what })).join(" "),
    },
    unread: [...own.unread, ...parents.flatMap(({ unread }) => unread)],
  };
}

function isStaffLine({ read, table }: Line): boolean {
  const role = readRole(read({ of: "person", what: "role" }).join(" "));
  return role ? role !== "student" : table.isStaff;
}

type LineResult =
  | { doubt: RowDoubt; kind: "doubt" }
  | { kind: "left" }
  | { kind: "nobody" }
  | { kind: "person"; row: ReadRow; unread: string[] };

function readPersonLine(
  line: Line & { isFullTable: boolean; order: DayOrder | "mixed" },
): LineResult {
  const { context, isFullTable, row } = line;
  const answer = context.answers.rows[row.id];
  const { names, text } = readName(line);
  const [name] = names;

  if (answer?.skip || isNote(line, text)) {
    return { kind: "nobody" };
  }

  if (saysLineLeft(line, text)) {
    return { kind: "left" };
  }

  const isStaff = isStaffLine(line);
  const birth = isStaff ? { birthDate: null, text: "" } : readBirth(line);

  const problem = findProblem({
    birthDate: birth.birthDate,
    birthText: birth.text,
    filled: countFilled(row),
    hasName: Boolean(name),
    isFullTable: isFullTable && !answer?.name,
    nameText: text,
  });

  if (!name || problem) {
    const value = problem === "birthDate" ? birth.text : text;

    return {
      doubt: {
        id: row.id,
        name: text,
        problem: problem ?? "name",
        row: row.row,
        sheet: row.sheet,
        value,
      },
      kind: "doubt",
    };
  }

  const { birthDate } = birth;
  const read = isStaff ? readStaffLine(line, name) : readStudentLine(line, { birthDate, name });
  return { kind: "person", ...read };
}

export function readPeople({
  context,
  table,
}: {
  context: ReadContext;
  table: SettledTable;
}): ReadPeople {
  const lines = table.rows.map((row) => ({ context, read: toReader({ row, table }), row, table }));

  const order = findDayOrder(
    lines.flatMap(({ read }) => read({ of: "person", what: "birthDate" })),
    context.usualOrder,
  );

  const isFullTable =
    table.rows.length >= FEWEST_ROWS &&
    table.rows.filter((row) => countFilled(row) >= FULL_ROW).length >= table.rows.length * MOST;

  const results = lines.map((line) => readPersonLine({ ...line, isFullTable, order }));

  return {
    doubts: results.flatMap((result) => (result.kind === "doubt" ? [result.doubt] : [])),
    left: results.filter(({ kind }) => kind === "left").length,
    rows: results.flatMap((result) => (result.kind === "person" ? [result.row] : [])),
    unreadPhones: results.flatMap((result) => (result.kind === "person" ? result.unread : [])),
  };
}
