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

/** Students away today that nobody said why, as the office's page has them. */
export async function countUnexplained(context: QueryContext): Promise<Counted | null> {
  const { facts, query, schoolId } = context;
  const { classIds, gradeKeys } = query;
  const answer = await askSchoolNow(seeAbsences, { schoolId });

  if (answer.status !== "ready") {
    return null;
  }

  const inClasses = new Set(
    facts.classes
      .filter(
        (one) =>
          (classIds.length === 0 || classIds.includes(one.id)) &&
          (gradeKeys.length === 0 || one.gradeKeys.some((key) => gradeKeys.includes(key))),
      )
      .map(({ name }) => name),
  );

  const isWhole = classIds.length === 0 && gradeKeys.length === 0;

  // A family that said they're coming later did say why.
  const open = answer.data.absences.filter(
    ({ className, state }) =>
      state !== "later" && (isWhole || (className !== null && inClasses.has(className))),
  );

  return toCounted(open.length);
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
