import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { byClassName } from "../classes/class-order";
import { type TeachingTrack, listTeaching } from "../teaching/list-teaching";
import { type ClassTest, listClassTests } from "./class-tests";
import { type TestToTake, seeTestToTake } from "./own-test";
import { listOwnTests } from "./own-tests";
import { type TestPile, seePile } from "./see-pile";
import { seeTest } from "./see-test";
import { type SeenTest } from "./test-schema";

export type TestPage = SeenTest;

/** Null for one that isn't there. */
export async function getTest(assignmentId: string): Promise<SchoolAnswer<TestPage | null>> {
  "use cache: private";

  return askSchool(seeTest, { assignmentId });
}

export async function getTestPile(assignmentId: string): Promise<SchoolAnswer<TestPile | null>> {
  "use cache: private";

  return askSchool(seePile, { assignmentId });
}

/** A class somebody may start a test for. */
export type ClassToTest = Pick<
  TeachingTrack,
  "className" | "classSubjectId" | "subjectKey" | "subjectName"
>;

/** Every test of the classes this person teaches, in any of their schools, and the classes a new one could be for. */
export async function getClassTests(): Promise<
  SchoolAnswer<{ classes: ClassToTest[]; tests: ClassTest[] }>
> {
  "use cache: private";

  const [seen, teaching] = await Promise.all([
    askSchool(listClassTests, {}),
    askSchool(listTeaching, { range: { days: 0, kind: "ahead" } }),
  ]);

  if (seen.status !== "ready") {
    return seen;
  }

  const tracks = teaching.status === "ready" ? teaching.data.tracks : [];
  // A class of several grades comes once for each.
  const once = new Map(tracks.map((track) => [track.classSubjectId, track]));

  return {
    data: {
      classes: [...once.values()]
        .toSorted((a, b) => byClassName(a.className, b.className))
        .map(({ className, classSubjectId, subjectKey, subjectName }) => ({
          className,
          classSubjectId,
          subjectKey,
          subjectName,
        })),
      tests: seen.data.tests,
    },
    status: "ready",
  };
}

/** A class that could have a test next. */
export type ClassForTest = {
  classSubjectId: string;
  name: string;
  /** Only for somebody who teaches at more than one. */
  schoolName: string | null;
};

/** Their other classes in the same subject that never had it, at any of their schools, its own grades first. */
export async function getClassesForTest(assignmentId: string): Promise<ClassForTest[]> {
  "use cache: private";

  const [own, teaching] = await Promise.all([
    askSchool(listOwnTests, {}),
    askSchool(listTeaching, { range: { days: 0, kind: "ahead" } }),
  ]);

  if (own.status !== "ready" || teaching.status !== "ready") {
    return [];
  }

  const { schools, tracks } = teaching.data;
  const test = own.data.tests.find(({ assignmentIds }) => assignmentIds.includes(assignmentId));

  if (!test) {
    return [];
  }

  const had = new Set(test.classes.map(({ classSubjectId }) => classSubjectId));
  const isOfGrade = ({ gradeKey }: { gradeKey: string }) => test.gradeKeys.includes(gradeKey);

  const inOrder = tracks
    .filter(
      ({ classSubjectId, subjectKey }) =>
        subjectKey === test.subjectKey && !had.has(classSubjectId),
    )
    .toSorted(
      (a, b) =>
        Number(isOfGrade(b)) - Number(isOfGrade(a)) || byClassName(a.className, b.className),
    );

  // A class of several grades comes once for each.
  const once = new Map(inOrder.map((track) => [track.classSubjectId, track]));

  return [...once.values()].map(({ classSubjectId, className, schoolId }) => ({
    classSubjectId,
    name: className,
    schoolName:
      schools.length > 1 ? (schools.find(({ id }) => id === schoolId)?.name ?? null) : null,
  }));
}

export async function getTestToTake(
  assignmentId: string,
): Promise<SchoolAnswer<TestToTake | null>> {
  "use cache: private";

  return askSchool(seeTestToTake, { assignmentId });
}
