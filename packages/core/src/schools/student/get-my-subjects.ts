import "server-only";
import { type SchoolAnswer } from "../access/school-answer";
import { askMyWork, getMyLibrary } from "./get-my-day";
import { type MyWork } from "./list-my-work";
import { type DayItem, openCourse, toLessonItem } from "./plan-day";

type Subject = Pick<MyWork["subjects"][number], "id" | "key" | "name">;

export type MySubject = Subject & {
  /** How far along the course they are. Null before the class follows one. */
  share: number | null;
};

/** A student's subjects that hold something for them: a course, or work a teacher gave. */
export async function getMySubjects(): Promise<
  SchoolAnswer<Pick<MyWork, "languages"> & { subjects: MySubject[] }>
> {
  "use cache: private";

  const answer = await askMyWork();

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: mine } = answer;
  const library = await getMyLibrary(mine);

  const subjects = mine.subjects.flatMap((subject): MySubject[] => {
    const { id, key, name } = subject;
    const opened = openCourse({ library, mine, subject });
    const lessons = opened?.course.units.flatMap((unit) => unit.lessons) ?? [];
    const done = lessons.filter((lesson) => opened?.doneLessonIds.includes(lesson.id));
    const hasWork = mine.work.some(({ classSubjectId }) => classSubjectId === id);

    return lessons.length > 0 || hasWork
      ? [{ id, key, name, share: lessons.length > 0 ? done.length / lessons.length : null }]
      : [];
  });

  return { data: { languages: mine.languages, subjects }, status: "ready" };
}

export type SubjectLesson = {
  /** Null for one the class hasn't reached. */
  item: DayItem | null;
  key: string;
  state: "ahead" | "done" | "next" | "open";
  title: string;
};

export type MySubjectPage = Pick<MyWork, "languages"> & {
  /** Work of the subject that isn't one of its lessons, newest first. */
  others: (DayItem & { isDone: boolean })[];
  subject: Subject;
  units: { id: string; lessons: SubjectLesson[]; title: string }[];
};

/** One subject in the course's own order: what's done, what's next and what the class hasn't reached. */
export async function getMySubject({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<MySubjectPage>> {
  "use cache: private";

  const answer = await askMyWork();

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

    if (opened?.next?.id === id) {
      return "next";
    }

    return isOpen.has(id) && mine.isYearOpen ? "open" : "ahead";
  };

  const others = mine.work
    .filter(
      ({ classSubjectId: id, isGiven, isOpen, kind, lessonId }) =>
        id === subject.id &&
        isGiven &&
        kind !== "quickCheck" &&
        // A test shows while they can take it. How it went is with their marks.
        (kind !== "test" || isOpen) &&
        !(lessonId && inCourse.has(lessonId)),
    )
    .toReversed();

  return {
    data: {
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
        subject,
        title: given.title ?? (given.lessonId && library.lessons.get(given.lessonId)?.title) ?? "",
      })),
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
