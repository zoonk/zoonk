import { type AssignmentKind, type ContentStage } from "@zoonk/db/enums";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type CourseUnit } from "../../library/courses/load-course-lessons";
import { isOldEnough } from "../work/old-enough";
import { findOpenLessons } from "../work/open-lessons";
import { type MyWork } from "./list-my-work";

type Subject = MyWork["subjects"][number];
type Given = MyWork["work"][number];

/** What opens something: work that's there, or a lesson the class hasn't opened yet. */
type Opens =
  | { assignmentId: string }
  | { classSubjectId: string; courseId: string; lessonId: string };

export type DayItem = {
  dueOn: string | null;
  /** The teacher wrote something about it. */
  hasWords: boolean;
  /** False for a test before its time, which is only a day to know about. */
  isOpen: boolean;
  isStarted: boolean;
  key: string;
  kind: AssignmentKind;
  minutes: number | null;
  opens: Opens;
  subject: Pick<Subject, "id" | "key" | "name">;
  title: string;
};

export type StudentCourse = { stage: ContentStage | null; units: CourseUnit[] };

export type Library = {
  courses: ReadonlyMap<string, StudentCourse>;
  /** By lesson. */
  lessons: ReadonlyMap<string, { minutes: number; title: string }>;
  /** The lessons proven to teach each official item. */
  lessonsOfItem: ReadonlyMap<string, readonly string[]>;
};

export type StudentDay = {
  /** What the class did on the days they weren't here, in order. Null when nothing is left of it. */
  catchUp: { day: string; items: DayItem[] }[] | null;
  due: DayItem[];
  /** A teacher has the class open on `top` right now, so it comes before anything they missed. */
  isInClass: boolean;
  /** The next lesson of each subject, when there's nothing else to do. */
  next: DayItem[];
  replies: DayItem[];
  tests: DayItem[];
  /** The one thing to do now. */
  top: DayItem | null;
};

const REPLY_DAYS = 7;
/** What a student does by themselves from Today. */
const DONE_HERE = new Set<AssignmentKind>([
  "file",
  "lesson",
  "practice",
  "readAloud",
  "test",
  "writing",
]);

function listCourseLessons(course: StudentCourse | undefined) {
  return course?.units.flatMap(({ lessons }) => lessons) ?? [];
}

function toItem({
  given,
  library,
  subject,
}: {
  given: Given;
  library: Library;
  subject: Subject;
}): DayItem {
  const lesson = given.lessonId ? library.lessons.get(given.lessonId) : undefined;

  return {
    dueOn: given.dueOn,
    hasWords: given.repliedAt !== null,
    isOpen: true,
    isStarted: given.isStarted,
    key: given.id,
    kind: given.kind,
    minutes: lesson?.minutes ?? null,
    opens: { assignmentId: given.id },
    subject,
    title: given.title ?? lesson?.title ?? "",
  };
}

/** The lessons this subject's class was given or taught, wherever a teacher said so. */
function listReachedLessons({
  library: { lessonsOfItem },
  subject,
  work,
}: {
  library: Library;
  subject: Subject;
  work: readonly Given[];
}): string[] {
  const given = work.flatMap(({ classSubjectId, isForClass, isGiven, lessonId }) =>
    classSubjectId === subject.id && isForClass && isGiven && lessonId ? [lessonId] : [],
  );

  const taught = subject.taught.flatMap(({ itemIds }) =>
    itemIds.flatMap((id) => lessonsOfItem.get(id) ?? []),
  );

  return [...new Set([...given, ...taught])];
}

/** A subject's course as this student may open it. Null without one, or with one for older readers. */
export function openCourse({
  library,
  mine,
  subject,
}: {
  library: Library;
  mine: MyWork;
  subject: Subject;
}) {
  const course = subject.courseId ? library.courses.get(subject.courseId) : undefined;

  if (
    !course ||
    !subject.courseId ||
    subject.age === null ||
    !isOldEnough({ age: subject.age, stage: course.stage })
  ) {
    return null;
  }

  const doneLessonIds = mine.work.flatMap(({ classSubjectId, isDone, lessonId }) =>
    classSubjectId === subject.id && isDone && lessonId ? [lessonId] : [],
  );

  return {
    course,
    courseId: subject.courseId,
    doneLessonIds,
    ...findOpenLessons({
      classLessonIds: listReachedLessons({ library, subject, work: mine.work }),
      doneLessonIds,
      lessons: listCourseLessons(course),
      mayGoAhead: subject.mayGoAhead,
    }),
  };
}

function findGivenLesson({
  lessonId,
  mine,
  subject,
}: {
  lessonId: string;
  mine: MyWork;
  subject: Subject;
}) {
  return mine.work.findLast(
    (given) => given.classSubjectId === subject.id && given.lessonId === lessonId,
  );
}

/** A lesson of the course, through what the class already has of it or as the one it opens next. */
export function toLessonItem({
  courseId,
  lesson,
  library,
  mine,
  subject,
}: {
  courseId: string;
  lesson: { id: string; minutes: number; title: string };
  library: Library;
  mine: MyWork;
  subject: Subject;
}): DayItem {
  const given = findGivenLesson({ lessonId: lesson.id, mine, subject });

  return given
    ? toItem({ given, library, subject })
    : {
        dueOn: null,
        hasWords: false,
        isOpen: true,
        isStarted: false,
        key: `${subject.id}:${lesson.id}`,
        kind: "lesson",
        minutes: lesson.minutes,
        opens: { classSubjectId: subject.id, courseId, lessonId: lesson.id },
        subject,
        title: lesson.title,
      };
}

function listMissed({ library, mine }: { library: Library; mine: MyWork }) {
  const seen = new Set<string>();

  return mine.awayOn
    .filter((day) => day < mine.today)
    .flatMap((day) => {
      const items = mine.subjects.flatMap((subject) => {
        const given = mine.work.filter(
          (one) =>
            one.classSubjectId === subject.id &&
            one.isGiven &&
            one.givenOn === day &&
            DONE_HERE.has(one.kind),
        );

        const opened = openCourse({ library, mine, subject });
        const givenLessons = new Set(given.map(({ lessonId }) => lessonId));

        const taught = new Set(
          subject.taught
            .filter((session) => session.day === day)
            .flatMap(({ itemIds }) => itemIds.flatMap((id) => library.lessonsOfItem.get(id) ?? [])),
        );

        const lessons = (opened?.open ?? []).filter(
          ({ id }) =>
            taught.has(id) && !givenLessons.has(id) && !opened?.doneLessonIds.includes(id),
        );

        return [
          ...lessons.map((lesson) =>
            toLessonItem({ courseId: opened?.courseId ?? "", lesson, library, mine, subject }),
          ),
          ...given
            .filter(({ isDone }) => !isDone)
            .map((one) => toItem({ given: one, library, subject })),
        ];
      });

      const fresh = items.filter(({ key }) => !seen.has(key));
      fresh.forEach(({ key }) => seen.add(key));
      return fresh.length > 0 ? [{ day, items: fresh }] : [];
    });
}

/** Soonest first. What has no day comes after, oldest first. */
function byDue(a: Given, b: Given): number {
  return (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9") || a.givenAt.localeCompare(b.givenAt);
}

/**
 * The one thing to do now, by rules a student could guess: a test that's open, then what the class has open, then what's late, then
 * the lesson the class is on, then whatever is due first. Nothing ever says it's late.
 */
function findTop({ mine, open }: { mine: MyWork; open: readonly Given[] }): Given | null {
  const openNow = new Set(mine.subjects.filter(({ isOpen }) => isOpen).map(({ id }) => id));

  const classLesson = (given: Given) =>
    given.kind === "lesson" && given.isForClass && given.isGiven;

  const sorted = open.toSorted(byDue);

  return (
    sorted.find(({ kind }) => kind === "test") ??
    open.findLast((given) => classLesson(given) && openNow.has(given.classSubjectId)) ??
    sorted.find(({ dueAt }) => dueAt !== null && dueAt < mine.now) ??
    open.findLast((given) => classLesson(given)) ??
    sorted[0] ??
    null
  );
}

const NOTHING: StudentDay = {
  catchUp: null,
  due: [],
  isInClass: false,
  next: [],
  replies: [],
  tests: [],
  top: null,
};

/** A student's day, from what they were given and where the class is. */
export function planDay({ library, mine }: { library: Library; mine: MyWork }): StudentDay {
  if (!mine.isYearOpen) {
    return NOTHING;
  }

  const subjectOf = new Map(mine.subjects.map((subject) => [subject.id, subject]));

  const show = (given: readonly Given[]) =>
    given.flatMap((one) => {
      const subject = subjectOf.get(one.classSubjectId);
      return subject ? [toItem({ given: one, library, subject })] : [];
    });

  const missed = listMissed({ library, mine });
  const isMissed = new Set(missed.flatMap(({ items }) => items.map(({ key }) => key)));

  const ongoing = mine.work.filter(
    ({ dueAt, isDone, kind, onScreen, opensAt }) =>
      !isDone &&
      (opensAt ?? "") <= mine.now &&
      // A test closes. Anything else can still be handed in after its day.
      (kind !== "test" || (onScreen && (dueAt === null || dueAt > mine.now))),
  );

  const open = ongoing.filter(
    ({ id, isGiven, isStarted, kind }) =>
      DONE_HERE.has(kind) && (isGiven || isStarted) && !isMissed.has(id),
  );

  const top = findTop({ mine, open });
  const rest = open.filter(({ id }) => id !== top?.id).toSorted(byDue);

  const next =
    open.length > 0 || missed.length > 0
      ? []
      : mine.subjects.flatMap((subject) => {
          const opened = openCourse({ library, mine, subject });

          return opened?.next
            ? [
                toLessonItem({
                  courseId: opened.courseId,
                  lesson: opened.next,
                  library,
                  mine,
                  subject,
                }),
              ]
            : [];
        });

  const lately = addIsoDays({ day: mine.today, days: -REPLY_DAYS });

  return {
    catchUp: missed.length > 0 ? missed : null,
    due: show(rest),
    isInClass: mine.subjects.some(({ id, isOpen }) => isOpen && id === top?.classSubjectId),
    next,
    replies: show(
      mine.work.filter(
        ({ isDone, repliedAt }) => isDone && repliedAt !== null && repliedAt > lately,
      ),
    ),
    tests: show(
      mine.work
        .filter(
          ({ dueAt, id, isDone, kind }) =>
            kind === "test" &&
            !isDone &&
            (dueAt ?? "") > mine.now &&
            !open.some((one) => one.id === id),
        )
        .toSorted(byDue),
    ).map((test) => ({ ...test, isOpen: false })),
    top: show(top ? [top] : [])[0] ?? null,
  };
}
