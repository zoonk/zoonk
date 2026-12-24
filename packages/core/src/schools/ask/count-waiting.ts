import "server-only";
import { seeAbsences } from "../absences/list-absences";
import { askSchoolNow } from "../access/run-school-capability";
import { seeFamiliesWaiting } from "../today/see-families-waiting";
import { type Counted, type QueryContext } from "./query-answer";

const toCounted = (value: number): Counted => ({
  parts: [{ before: null, key: "whole", name: null, value }],
  pointKey: null,
  unit: "count",
});

/** Students away today that nobody said why, as the office's page has them. A child is looked for by day. */
export async function countUnexplained(context: QueryContext): Promise<Counted | null> {
  const { query, schoolId } = context;
  const { classIds, gradeKeys, subjectKeys } = query;

  if (subjectKeys.length > 0) {
    return { notBySubject: true, parts: [], pointKey: null, unit: "count" };
  }

  const answer = await askSchoolNow(seeAbsences, { schoolId });

  if (answer.status !== "ready") {
    return null;
  }

  const { absences, today } = answer.data;

  // The page lists earlier days nobody asked about too, and a child missing since yesterday is away now. A
  // family that said they're coming later did say why.
  const open = absences.filter(
    ({ day, state }) => state !== "later" && (day === today || state === "alarm"),
  );

  // One child each, in the class of the last day they were looked for.
  const byDay = open.toSorted((a, b) => a.day.localeCompare(b.day));
  const children = [...new Map(byDay.map((one) => [one.personId, one])).values()];

  return toCounted(
    children.filter(
      ({ classId, gradeKey }) =>
        (classIds.length === 0 || (classId !== null && classIds.includes(classId))) &&
        (gradeKeys.length === 0 || (gradeKey !== null && gradeKeys.includes(gradeKey))),
    ).length,
  );
}

/** Families who wrote before today and nobody opened it. They wrote to a person, so no class has a part of it. */
export async function countFamiliesWaiting({
  query: { classIds, gradeKeys, subjectKeys },
  schoolId,
}: QueryContext): Promise<Counted | null> {
  if ([classIds, gradeKeys, subjectKeys].some((asked) => asked.length > 0)) {
    return null;
  }

  const answer = await askSchoolNow(seeFamiliesWaiting, { schoolId });
  return answer.status === "ready" ? toCounted(answer.data.waiting.length) : null;
}
