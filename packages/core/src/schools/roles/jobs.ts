import "server-only";
import { z } from "zod";
import { type SchoolFacts } from "../access/school-facts";
import { localizedSchema } from "../places/place-schema";
import { findSchoolPlace } from "../schools/school-place";
import { getSchoolRole } from "./role-list";

const OF_CLASS = {
  columns: { id: true, name: true },
  with: { year: { columns: { state: true } } },
} as const;

/** A class goes by the same name every year. What somebody does is said for the first of these they have a job in. */
const YEARS = ["open", "draft", "closed"] as const;

/** What a job's row is read with, to say what it's for. */
export const JOB_COLUMNS = {
  columns: { id: true, personId: true, role: true },
  with: {
    classSubject: { columns: { id: true, subjectKey: true }, with: { schoolClass: OF_CLASS } },
    schoolClass: OF_CLASS,
  },
} as const;

type InClass = { id: string; name: string; year: { state: (typeof YEARS)[number] } };

type JobRow = {
  classSubject: { id: string; schoolClass: InClass; subjectKey: string } | null;
  id: string;
  personId: string;
  role: string;
  schoolClass: InClass | null;
};

export const jobSchema = z
  .object({
    /** Null for a job in the whole school, or with one student. */
    class: z.object({ id: z.string(), name: z.string() }).nullable(),
    id: z.string(),
    /** Only a job the school made has one. */
    name: z.string().nullable(),
    role: z.string(),
    /** Null for a whole class: every subject that names nobody else. */
    subject: z.object({ id: z.string(), name: localizedSchema }).nullable(),
  })
  .meta({ id: "SchoolJob" });
export type SchoolJob = z.output<typeof jobSchema>;

const getClass = ({ classSubject, schoolClass }: JobRow) =>
  schoolClass ?? classSubject?.schoolClass ?? null;

function keepOneYear(rows: readonly JobRow[]): JobRow[] {
  const states = rows.map((row) => getClass(row)?.year.state);
  const shown = YEARS.find((state) => states.includes(state));
  return rows.filter((_, at) => states[at] === undefined || states[at] === shown);
}

/** What each of these people does at the school, with its class and subject by name. */
export function nameJobs(
  rows: readonly JobRow[],
  school: Pick<SchoolFacts, "kind" | "place" | "settings">,
): Map<string, SchoolJob[]> {
  const { subjects } = findSchoolPlace(school);

  const toJob = (row: JobRow): SchoolJob => {
    const { classSubject, id, role } = row;
    const ofClass = getClass(row);
    const name = subjects.find(({ key }) => key === classSubject?.subjectKey)?.name;

    return {
      class: ofClass && { id: ofClass.id, name: ofClass.name },
      id,
      name: getSchoolRole({ role, school }).name,
      role,
      subject: classSubject && {
        id: classSubject.id,
        name: name ?? { en: classSubject.subjectKey },
      },
    };
  };

  const byPerson = Map.groupBy(rows, ({ personId }) => personId);

  return new Map([...byPerson].map(([id, own]) => [id, keepOneYear(own).map((row) => toJob(row))]));
}
