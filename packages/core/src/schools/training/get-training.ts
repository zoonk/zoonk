import "server-only";
import { type z } from "zod";
import {
  type TrainingCourse,
  listTrainingCourses,
  listTrainingCoursesById,
} from "../../courses/training-courses";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { readCurrentLessonVersion } from "../../library/lessons/lesson-versions";
import { toStudiedMinutes } from "../../progress/studied-minutes";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listTrainingHours, seeTraining, seeTrainingLesson } from "./see-training";

type Mine = z.output<typeof seeTraining.output>;

export type CourseToTake = {
  done: number;
  id: string;
  isBegun: boolean;
  lessons: number;
  /** Really spent, by our clock. */
  minutes: number;
  /** The one that's open, else the first that isn't done. */
  nextLessonId: string;
  /** Its first lesson's, so the course looks the same however far they are. */
  picture: LessonIcon | null;
  title: string;
};

export type Training = { certificates: Mine["certificates"]; courses: CourseToTake[] };

function toCourse(course: TrainingCourse, { lessons }: Mine): CourseToTake[] {
  const own = new Map(lessons.map((row) => [row.lessonId, row]));
  const done = course.lessons.filter(({ id }) => own.get(id)?.isDone);

  const isOpen = ({ id }: { id: string }) => {
    const row = own.get(id);
    return row !== undefined && row.openVersion !== null && !row.isDone;
  };

  const next =
    course.lessons.find((lesson) => isOpen(lesson)) ??
    course.lessons.find((lesson) => !done.includes(lesson)) ??
    course.lessons.at(-1);

  const seconds = done.reduce((sum, { id }) => sum + (own.get(id)?.seconds ?? 0), 0);

  return next
    ? [
        {
          done: done.length,
          id: course.id,
          isBegun: course.lessons.some(({ id }) => own.has(id)),
          lessons: course.lessons.length,
          minutes: toStudiedMinutes(seconds),
          nextLessonId: next.id,
          picture: course.lessons.find(({ picture }) => picture)?.picture ?? null,
          title: course.title,
        },
      ]
    : [];
}

/** The courses for teachers in their language, the ones they began first, and what they finished. */
export async function getTraining({
  language,
  schoolId,
}: {
  language: string;
  schoolId: string;
}): Promise<SchoolAnswer<Training>> {
  "use cache: private";

  const answer = await askSchool(seeTraining, { schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const mine = answer.data;
  const begun = [...new Set(mine.lessons.map(({ courseId }) => courseId))];

  const [offered, own] = await Promise.all([
    listTrainingCourses(language),
    listTrainingCoursesById(begun.toSorted()),
  ]);

  const finished = new Set(mine.certificates.map(({ courseId }) => courseId));
  const first = begun.flatMap((id) => own.find((course) => course.id === id) ?? []);
  const others = offered.filter(({ id }) => !begun.includes(id));

  return {
    data: {
      certificates: mine.certificates,
      courses: [...first, ...others]
        .filter(({ id }) => !finished.has(id))
        .flatMap((course) => toCourse(course, mine)),
    },
    status: answer.status,
  };
}

/** One lesson of a course, as this teacher sees it. */
export async function getTrainingLesson({
  courseId,
  lessonId,
  schoolId,
}: {
  courseId: string;
  lessonId: string;
  schoolId: string;
}) {
  "use cache: private";

  const [mine, [course], current] = await Promise.all([
    askSchool(seeTraining, { schoolId }),
    listTrainingCoursesById([courseId]),
    readCurrentLessonVersion(lessonId),
  ]);

  if (mine.status !== "ready") {
    return mine;
  }

  const open = mine.data.lessons.find((row) => row.lessonId === lessonId)?.openVersion;

  if (!current || !course?.lessons.some(({ id }) => id === lessonId)) {
    return { status: "notFound" as const };
  }

  const read = async (version: number) => {
    const answer = await askSchool(seeTrainingLesson, { courseId, lessonId, schoolId, version });
    const played = answer.status === "ready" ? answer.data.played : null;

    return answer.status === "ready" && played
      ? { ...played, learnerId: answer.data.learnerId, version }
      : null;
  };

  // A lesson written again since they opened it goes on as it was, for as long as we still have it.
  const seen = (open && (await read(open))) || (await read(current));

  return seen
    ? {
        data: { ...seen, courseId, next: findNext({ course, lessonId, mine: mine.data }) },
        status: "ready" as const,
      }
    : { status: "notFound" as const };
}

export type TrainingLessonPage = Extract<
  Awaited<ReturnType<typeof getTrainingLesson>>,
  { status: "ready" }
>["data"];

/** The next one they haven't done, after this one first. */
function findNext({
  course: { lessons },
  lessonId,
  mine,
}: {
  course: TrainingCourse;
  lessonId: string;
  mine: Mine;
}): { id: string; picture: LessonIcon | null; title: string } | null {
  const done = new Set(mine.lessons.filter(({ isDone }) => isDone).map((row) => row.lessonId));
  const at = lessons.findIndex(({ id }) => id === lessonId);

  const next = [...lessons.slice(at + 1), ...lessons.slice(0, at)].find(({ id }) => !done.has(id));
  return next ? { id: next.id, picture: next.picture, title: next.title } : null;
}

export async function getTrainingHours({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(listTrainingHours, { schoolId });
}
