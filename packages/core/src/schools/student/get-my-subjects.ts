import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { listTrainingCoursesById } from "../../courses/training-courses";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { defineSchoolTask } from "../phone/define-school-task";
import { dayItemSchema, ownSubjectSchema } from "./day-contract";
import { getMyLibrary } from "./get-my-day";
import { listMyWork, myWorkSchema } from "./list-my-work";
import { openCourse, toLessonItem } from "./plan-day";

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

const subjectLessonSchema = z.object({
  /** Null for one the class hasn't reached. */
  item: dayItemSchema.nullable(),
  key: z.string(),
  picture: lessonIconSchema,
  state: z.enum(["ahead", "done", "next", "open"]),
  title: z.string(),
});
export type SubjectLesson = z.output<typeof subjectLessonSchema>;

const mySubjectPageSchema = z.object({
  /** The course they finished, whose certificate is theirs. Null before that. */
  finishedCourseId: uuidSchema().nullable(),
  languages: myWorkSchema.shape.languages,
  /** Work of the subject that isn't one of its lessons, newest first. */
  others: z.array(dayItemSchema.extend({ isDone: z.boolean() })),
  /** The course of a language they learn at their own pace. Null for any other subject. */
  speakingCourseId: uuidSchema().nullable(),
  subject: ownSubjectSchema,
  units: z.array(
    z.object({ id: z.string(), lessons: z.array(subjectLessonSchema), title: z.string() }),
  ),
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

/** One subject in the course's own order: what's done, what's next and what the class hasn't reached. */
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

  const { data: mine } = answer;
  const subject = mine.subjects.find(({ id }) => id === classSubjectId);

  if (!subject) {
    return { status: "notFound" };
  }

  const library = await getMyLibrary(mine);
  const opened = openCourse({ library, mine, subject });
  const isOpen = new Set(opened?.open.map(({ id }) => id));

  const inCourse = new Set(
    opened?.course.units.flatMap(({ lessons }) => lessons.map(({ id }) => id)),
  );

  const getState = (id: string): SubjectLesson["state"] => {
    if (opened?.doneLessonIds.includes(id)) {
      return "done";
    }

    // Where they are in a language is for the language itself to say.
    if (subject.language) {
      return "ahead";
    }

    if (opened?.next?.id === id) {
      return "next";
    }

    return isOpen.has(id) && mine.isYearOpen ? "open" : "ahead";
  };

  const others = mine.work
    .filter(
      ({ classSubjectId: id, isGiven, isOpen: canTake, kind, lessonId }) =>
        id === subject.id &&
        isGiven &&
        kind !== "quickCheck" &&
        // A test shows while they can take it. How it went is with their marks.
        (kind !== "test" || canTake) &&
        !(lessonId && inCourse.has(lessonId)),
    )
    .toReversed();

  return {
    data: {
      finishedCourseId: await findFinishedCourse(opened),
      languages: mine.languages,
      others: others.map((given) => ({
        dueOn: given.dueOn,
        hasWords: given.repliedAt !== null,
        isAgain: given.kind === "test" && given.isDone,
        isDone: given.isDone,
        isMissed: false,
        isOpen: true,
        isStarted: given.isStarted,
        key: given.id,
        kind: given.kind,
        minutes: null,
        opens: { assignmentId: given.id },
        opensOn: given.opensOn,
        picture: library.lessons.get(given.lessonId ?? "")?.picture ?? null,
        subject,
        title: given.title ?? (given.lessonId && library.lessons.get(given.lessonId)?.title) ?? "",
      })),
      speakingCourseId: subject.language ? subject.courseId : null,
      subject,
      units: (opened?.course.units ?? []).map(({ id, lessons, title }) => ({
        id,
        lessons: lessons.map((lesson) => {
          const state = getState(lesson.id);

          return {
            item:
              state === "ahead" || !opened
                ? null
                : toLessonItem({ courseId: opened.courseId, lesson, library, mine, subject }),
            key: lesson.id,
            picture: lesson.picture,
            state,
            title: lesson.title,
          };
        }),
        title,
      })),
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
