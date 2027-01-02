import "server-only";
import { type OtherCourse, listOtherCourses } from "../../courses/school-courses";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { toCategory } from "../content/subject-category";
import { type Localized } from "../places/place-schema";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { type ShelfClass, listCourseGrades } from "./course-shelf";

type HasCourse = { classId: string; has: boolean };

export type Shelf = {
  classes: { id: string; name: string }[];
  courses: (OtherCourse & { classes: HasCourse[] })[];
  /** Null when no grade of theirs is old enough for one. */
  grade: string | null;
  grades: { key: string; name: Localized }[];
  languages: string[];
};

function listHas({
  classes,
  courseId,
  grade,
}: {
  classes: readonly ShelfClass[];
  courseId: string;
  grade: string;
}): HasCourse[] {
  return classes.map(({ id, subjects }) => ({
    classId: id,
    has: subjects.some(({ grades }) =>
      grades.some((one) => one.grade === grade && one.course === courseId),
    ),
  }));
}

/**
 * Zoonk's own courses that one grade could have beside what it's taught, those on the subjects this person teaches
 * first. What a class is taught has its course already, so it isn't here.
 */
export async function getCourseShelf({
  classId,
  grade,
  schoolId,
}: {
  /** The class it's opened from, whose grade it's for unless another is asked. */
  classId?: string;
  grade?: string;
  schoolId: string;
}): Promise<SchoolAnswer<Shelf>> {
  "use cache: private";

  const answer = await askSchool(listCourseGrades, { schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { classes, grades, languages } = answer.data;
  const ofClass = classes.find(({ id }) => id === classId)?.gradeKeys ?? [];
  const suits = classId ? grades.filter(({ key }) => ofClass.includes(key)) : grades;
  const shown = suits.find(({ key }) => key === grade) ?? suits[0];

  if (!shown) {
    return {
      data: { classes: [], courses: [], grade: null, grades: [], languages },
      status: "ready",
    };
  }

  const inGrade = classes.filter(({ gradeKeys }) => gradeKeys.includes(shown.key));

  const taught = new Set<string>(
    inGrade.flatMap(({ subjects }) => subjects.map(({ key }) => toCategory(key))),
  );

  const isTheirs = ({ categories }: OtherCourse) => categories.some((one) => taught.has(one));
  const courses = await listOtherCourses(getTeachingLanguage(languages));

  return {
    data: {
      classes: inGrade.map(({ id, name }) => ({ id, name })),
      courses: courses
        .toSorted((a, b) => Number(isTheirs(b)) - Number(isTheirs(a)))
        .map((course) => ({
          ...course,
          classes: listHas({ classes: inGrade, courseId: course.id, grade: shown.key }),
        })),
      grade: shown.key,
      grades: suits,
      languages,
    },
    status: "ready",
  };
}
