import { type ListRole } from "./role-words";

export type ListContact = { address: string; channel: "call" | "email" | "text" };

type Named = { calledName: string | null; familyName: string | null; givenName: string };

/** Someone the list names, before anything is saved. `rows` are the lines that said so. */
type ListPerson = Named & {
  birthDate: string | null;
  contacts: ListContact[];
  id: string;
  languages: string[];
  /** By the name the school's own column has, the one that finds them again first. */
  numbers: { label: string; value: string }[];
  rows: string[];
};

export type ListAdult = Omit<ListPerson, "birthDate" | "numbers">;

export type ListStudent = ListPerson & {
  adults: { adultId: string; relation: string }[];
  /** The first is their own class, and the others are extra ones. */
  classKeys: string[];
  /** Theirs, to log in with. A family's is among its contacts. */
  emails: string[];
  /** By class. Null in one of several grades until somebody says which is theirs. */
  grades: Record<string, string | null>;
  /** In one line, from however many columns had it. */
  homeAddress: string | null;
  rollNumber: number | null;
};

/** One line of a staff list: a class with what this person teaches there. Either may be missing. */
type ListTeaching = { classKeys: string[]; subjects: string[] };

export type ListStaff = ListPerson & {
  role: ListRole | null;
  /** The list's own words for a job we have no role for. */
  roleText: string | null;
  teaches: ListTeaching[];
};

/** What a class learns, and what its students read at home where that's the language their school teaches in. */
export type PickedLanguage = { reads?: string; to: string };

export type ListClass = { gradeKeys: string[]; key: string; name: string; shift: string | null };

export type RowProblem = "birthDate" | "letter" | "name" | "short";
/** One line a person has to look at, with what we did read of it. */
export type RowDoubt = {
  id: string;
  name: string;
  problem: RowProblem;
  row: number;
  sheet: string | null;
  value: string;
};
/** Everyone here may be one person. Someone already at the school has the id they have there. */
export type SamePersonDoubt = { id: string; people: string[] };
export type ClassDoubt = { key: string; name: string; students: number };
/** A class of several grades with the children nobody gave one, each by a line that names them. */
export type GradeDoubt = {
  gradeKeys: string[];
  key: string;
  name: string;
  students: { name: string; row: string }[];
};
/** "6/7" with nothing beside it to say what the numbers are. One stands for every class named so. */
export type PairDoubt = { gradeKeys: string[]; name: string };

/** What the person who brought the list said about its doubts. */
export type ListAnswers = {
  /** The class of everyone the list gives none, such as a teacher's own list of names. */
  classForRest?: { gradeKeys: string[]; name: string };
  classes: Record<string, string[]>;
  /** Whose the emails are under a heading that doesn't say. */
  language?: "learning" | "home";
  emails?: "family" | "students";
  /** What "Red" is beside several grades: one class, or one in each. */
  names?: "byGrade" | "together";
  /** What "6/7" is in this list. */
  pairs?: "grades" | "section";
  rows: Record<
    string,
    { birthDate?: string | null; gradeKey?: string; name?: string; skip?: boolean }
  >;
  samePerson: Record<string, boolean>;
  /** What a teacher alone teaches the classes of their list. A school's have every subject of their grades. */
  teaches?: string[];
};

export const NO_ANSWERS: ListAnswers = { classes: {}, rows: {}, samePerson: {} };
