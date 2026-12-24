import "server-only";
import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import {
  type OtherCourse,
  listOfficialCourses,
  listOtherCourses,
  readsWholeCatalog,
} from "../../courses/school-courses";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { toCourseSubject } from "../classes/class-shape";
import { getSharedCurricula } from "../curricula/shared-curricula";
import { type Localized } from "../places/place-schema";
import { type ShelfClass, listCourseGrades } from "./course-shelf";

type Named = { key: string; name: Localized };

type Shelf = {
  classes: { id: string; name: string }[];
  /** Null for someone with no classes yet. */
  grade: string | null;
  grades: Named[];
  languages: string[];
  official: (Named & { classes: HasCourse[]; courseId: string | null; items: number })[];
  others: (OtherCourse & { classes: HasCourse[] })[];
};

type HasCourse = { classId: string; has: boolean };

function listHas({
  classes,
  courseId,
  grade,
  subjectKey,
}: {
  classes: readonly ShelfClass[];
  /** Null for one nobody wrote yet, which a class has once it asked for it. */
  courseId: string | null;
  grade: string;
  subjectKey: string;
}): HasCourse[] {
  return classes.map(({ id, subjects }) => {
    const subject = subjects.find(({ key }) => key === subjectKey);
    const given = subject?.grades.find((one) => one.grade === grade);
    const hasIt = courseId !== null && given?.course === courseId;
    return { classId: id, has: hasIt || given?.wantsCourse === true };
  });
}

/** The courses that fit one grade: the ones its official curriculum asks for, then Zoonk's own. */
export async function getCourseShelf({
  grade,
  schoolId,
}: {
  grade?: string;
  schoolId: string;
}): Promise<SchoolAnswer<Shelf>> {
  "use cache: private";

  const answer = await askSchool(listCourseGrades, { schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { classes, grades, languages, writesLessons } = answer.data;
  const shown = grades.find(({ key }) => key === grade) ?? grades[0];
  const language = getContentLocale(languages[0] ?? "") ?? DEFAULT_LOCALE;

  if (!shown) {
    return {
      data: { classes: [], grade: null, grades: [], languages, official: [], others: [] },
      status: answer.status,
    };
  }

  const followed = [...new Set(shown.subjects.flatMap(({ curriculum }) => curriculum ?? []))];
  const curricula = await getSharedCurricula(followed.toSorted());

  const [written, others] = await Promise.all([
    listOfficialCourses({
      curriculumIds: curricula.map(({ id }) => id).toSorted(),
      gradeKey: shown.key,
      language,
    }),
    readsWholeCatalog(shown.age) ? listOtherCourses(language) : [],
  ]);

  const inGrade = classes.filter(({ gradeKeys }) => gradeKeys.includes(shown.key));

  const official = shown.subjects.flatMap((subject) => {
    const curriculum = curricula.find(({ publisherId }) => publisherId === subject.curriculum);

    const items = curriculum?.counts.find(
      (count) => count.grade === shown.key && count.subject === subject.key,
    )?.items;

    const course = written.find(
      ({ curriculumId, subjectKey }) =>
        curriculumId === curriculum?.id && subjectKey === subject.key,
    );

    return items && (course || writesLessons)
      ? [
          {
            classes: listHas({
              classes: inGrade,
              courseId: course?.id ?? null,
              grade: shown.key,
              subjectKey: subject.key,
            }),
            courseId: course?.id ?? null,
            items,
            key: subject.key,
            name: subject.name,
          },
        ]
      : [];
  });

  return {
    data: {
      classes: inGrade.map(({ id, name }) => ({ id, name })),
      grade: shown.key,
      grades: grades.map(({ key, name }) => ({ key, name })),
      languages,
      official,
      others: others.map((course) => ({
        ...course,
        classes: listHas({
          classes: inGrade,
          courseId: course.id,
          grade: shown.key,
          subjectKey: toCourseSubject(course.id),
        }),
      })),
    },
    status: answer.status,
  };
}
