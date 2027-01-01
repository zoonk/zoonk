import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { listTrainingCoursesById } from "../../courses/training-courses";
import { type CourseUnit } from "../../library/courses/load-course-lessons";
import { loadLanguagePath } from "../../library/courses/load-language-path";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { seeMyLanguage } from "../language/placement";
import { defineSchoolTask } from "../phone/define-school-task";
import { dayItemSchema, ownSubjectSchema, studentDaySchema } from "./day-contract";
import { getMyLibrary } from "./get-my-day";
import { listMyWork, myWorkSchema } from "./list-my-work";
import { openCourse, planDay, toItem, toLessonItem } from "./plan-day";
import { type LessonState, planTopics, subjectTopicSchema } from "./plan-subject";

const mySubjectsSchema = z.object({
  languages: myWorkSchema.shape.languages,
  subjects: z.array(
    ownSubjectSchema.extend({
      /** How far along the course they are. Null before the class follows one. */
      share: z.number().nullable(),
    }),
  ),
});

type MySubject = z.output<typeof mySubjectsSchema>["subjects"][number];

/** A student's subjects that hold something for them: a course, or work a teacher gave. */
export async function getMySubjects(): Promise<SchoolAnswer<z.output<typeof mySubjectsSchema>>> {
  "use cache: private";

  const answer = await askSchool(listMyWork, {});

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: mine } = answer;
  const library = await getMyLibrary(mine);

  const subjects = mine.subjects.flatMap((subject): MySubject[] => {
    const { id, key, language, name } = subject;
    const opened = openCourse({ library, mine, subject });
    const lessons = opened?.course.units.flatMap((unit) => unit.lessons) ?? [];
    const done = lessons.filter((lesson) => opened?.doneLessonIds.includes(lesson.id));
    const hasWork = mine.work.some(({ classSubjectId }) => classSubjectId === id);

    return lessons.length > 0 || hasWork || language
      ? [
          {
            id,
            key,
            language,
            name,
            share: lessons.length > 0 ? done.length / lessons.length : null,
          },
        ]
      : [];
  });

  return { data: { languages: mine.languages, subjects }, status: "ready" };
}

const mySubjectPageSchema = z.object({
  /** The same as their Today, in this one subject. */
  day: studentDaySchema,
  /** The course they finished, whose certificate is theirs. Null before that. */
  finishedCourseId: uuidSchema().nullable(),
  languages: myWorkSchema.shape.languages,
  subject: ownSubjectSchema,
  today: myWorkSchema.shape.today,
  /** The one they're on, a few ahead, then those they had, newest first. */
  topics: z.array(subjectTopicSchema),
  /** What they handed in that isn't a lesson of the course, newest first. */
  work: z.array(dayItemSchema),
});
export type MySubjectPage = z.output<typeof mySubjectPageSchema>;

/** The course when it's one with an end, every lesson of it is written, and they did them all. */
async function findFinishedCourse(opened: ReturnType<typeof openCourse>): Promise<string | null> {
  if (!opened || opened.next) {
    return null;
  }

  const [course] = await listTrainingCoursesById([opened.courseId]);
  const done = new Set(opened.doneLessonIds);
  return course?.isWhole && course.lessons.every(({ id }) => done.has(id)) ? course.id : null;
}

/** Every lesson of a language's course, written or not. Its outline may be a few minutes old. */
async function getLanguageUnits(courseId: string): Promise<CourseUnit[]> {
  "use cache";
  cacheLife("minutes");

  const path = await loadLanguagePath(courseId);
  const byChapter = Map.groupBy(path?.lessons ?? [], ({ chapterId }) => chapterId);

  return [...byChapter].map(([id, lessons]) => ({
    id,
    lessons: lessons.map(({ id: lessonId, minutes, picture, title }) => ({
      id: lessonId,
      minutes,
      picture,
      title,
    })),
    title: lessons[0]?.chapterTitle ?? "",
  }));
}

/** Where a student is in a language, which is for the language itself to say. */
async function readLanguageTopics({
  classSubjectId,
  courseId,
}: {
  classSubjectId: string;
  courseId: string;
}) {
  const [answer, units] = await Promise.all([
    askSchool(seeMyLanguage, { classSubjectId, courseId }),
    getLanguageUnits(courseId),
  ]);

  const mine = answer.status === "ready" ? answer.data : null;

  return {
    lessonOn: mine?.lessonOn ?? null,
    next: mine?.lesson?.review === false ? mine.lesson.id : null,
    units,
  };
}

/** One subject as they'd meet it on Today, then its topics and what they handed in. */
export async function getMySubject({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<MySubjectPage>> {
  "use cache: private";

  const answer = await askSchool(listMyWork, {});

  if (answer.status !== "ready") {
    return answer;
  }

  const subject = answer.data.subjects.find(({ id }) => id === classSubjectId);

  if (!subject) {
    return { status: "notFound" };
  }

  const mine = {
    ...answer.data,
    subjects: [subject],
    work: answer.data.work.filter((given) => given.classSubjectId === subject.id),
  };

  const library = await getMyLibrary(mine);
  const opened = openCourse({ library, mine, subject });

  const language =
    opened && subject.language
      ? await readLanguageTopics({ classSubjectId, courseId: opened.courseId })
      : null;

  const units = language?.units ?? opened?.course.units ?? [];
  const next = language ? language.next : opened?.next?.id;
  const done = new Set(opened?.doneLessonIds);
  const open = new Set(language ? [] : opened?.open.map(({ id }) => id));
  const inCourse = new Set(units.flatMap(({ lessons }) => lessons.map(({ id }) => id)));

  const getState = (id: string): LessonState => {
    if (done.has(id)) {
      return "done";
    }

    if (!mine.isYearOpen) {
      return "ahead";
    }

    if (next === id) {
      return "next";
    }

    return open.has(id) ? "open" : "ahead";
  };

  const handedIn = mine.work.filter(
    ({ isDone, isGiven, kind, lessonId }) =>
      isDone && isGiven && kind !== "quickCheck" && !(lessonId && inCourse.has(lessonId)),
  );

  return {
    data: {
      day: planDay({ library, mine }),
      finishedCourseId: await findFinishedCourse(opened),
      languages: mine.languages,
      subject,
      today: mine.today,
      topics: opened
        ? planTopics({
            getState,
            lessonOn: language ? language.lessonOn : (next ?? null),
            toItem: (lesson) =>
              toLessonItem({ courseId: opened.courseId, lesson, library, mine, subject }),
            units,
          })
        : [],
      work: handedIn.toReversed().map((given) => toItem({ given, library, subject })),
    },
    status: "ready",
  };
}

export const openMySubjects = defineSchoolTask({
  input: z.strictObject({}),
  name: "openMySubjects",
  output: mySubjectsSchema,
  run: getMySubjects,
});

export const openMySubject = defineSchoolTask({
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "openMySubject",
  output: mySubjectPageSchema,
  run: getMySubject,
});
