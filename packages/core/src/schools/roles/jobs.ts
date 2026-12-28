import "server-only";
import { z } from "zod";
import { type SchoolFacts } from "../access/school-facts";
import { localizedSchema } from "../places/place-schema";
import { findSchoolPlace } from "../schools/school-place";
import { getSchoolRole } from "./role-list";

const OF_CLASS = { columns: { id: true, name: true } } as const;

/** What a job's row is read with, to say what it's for. */
export const JOB_COLUMNS = {
  columns: { id: true, personId: true, role: true },
  with: {
    classSubject: { columns: { id: true, subjectKey: true }, with: { schoolClass: OF_CLASS } },
    schoolClass: OF_CLASS,
  },
} as const;

type InClass = { id: string; name: string };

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

/** What each of these people does at the school, with its class and subject by name. */
export function nameJobs(
  rows: readonly JobRow[],
  school: Pick<SchoolFacts, "kind" | "place" | "settings">,
): Map<string, SchoolJob[]> {
  const { subjects } = findSchoolPlace(school);

  const toJob = ({ classSubject, id, role, schoolClass }: JobRow): SchoolJob => {
    const ofClass = schoolClass ?? classSubject?.schoolClass ?? null;
    const name = subjects.find(({ key }) => key === classSubject?.subjectKey)?.name;

    return {
      class: ofClass,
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
  return new Map([...byPerson].map(([id, own]) => [id, own.map((row) => toJob(row))]));
}
