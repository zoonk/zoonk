import { type AssignmentKind, type ContentStage } from "@zoonk/db/enums";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type CourseUnit } from "../../library/courses/load-course-lessons";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { isOldEnough } from "../work/old-enough";
import { findOpenLessons } from "../work/open-lessons";
import { type DayItem, type StudentDay } from "./day-contract";
import { type MyWork } from "./list-my-work";
import { listMissedClasses } from "./missed-classes";

type Subject = MyWork["subjects"][number];
type Given = MyWork["work"][number];

export type StudentCourse = { stage: ContentStage | null; units: CourseUnit[] };

export type Library = {
  courses: ReadonlyMap<string, StudentCourse>;
  /** By lesson. */
  lessons: ReadonlyMap<string, { minutes: number; picture: LessonIcon | null; title: string }>;
  /** The lessons proven to teach each official item. */
  lessonsOfItem: ReadonlyMap<string, readonly string[]>;
  /** What each official item is called, for the days they were away. */
  topics: ReadonlyMap<string, { picture: LessonIcon | null; title: string }>;
};

const REPLY_DAYS = 7;
/** What there is only to look at is never done, so it leaves by itself. */
const LOOK_DAYS = 7;
/** What a student does by themselves from Today. A test, only while it's open on their screen. */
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

export function toItem({
  given,
  library,
  subject,
}: {
  given: Given;
  library: Pick<Library, "lessons">;
  subject: Subject;
}): DayItem {
  const lesson = given.lessonId ? library.lessons.get(given.lessonId) : undefined;

  return {
    dueOn: given.dueOn,
    hasWords: given.repliedAt !== null,
    isAgain: given.kind === "test" && given.isDone && given.isOpen,
    isMissed: false,
    isOpen: given.isOpen,
    isStarted: given.isStarted,
    key: given.id,
    kind: given.kind,
    minutes: lesson?.minutes ?? null,
    opens: { assignmentId: given.id },
    opensOn: given.opensOn,
    picture: lesson?.picture ?? null,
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
  const { age, courseId } = subject;
  const course = library.courses.get(courseId ?? "");

  if (!course || !courseId || age === null || !isOldEnough({ age, stage: course.stage })) {
    return null;
  }

  const doneHere = mine.work.flatMap(({ classSubjectId, isDone, lessonId }) =>
    classSubjectId === subject.id && isDone && lessonId ? [lessonId] : [],
  );

  const doneLessonIds = [...doneHere, ...mine.doneBefore];

  return {
    course,
    courseId,
    doneLessonIds,
    ...findOpenLessons({
      classLessonIds: listReachedLessons({ library, subject, work: mine.work }),
      doneLessonIds,
      lessons: listCourseLessons(course),
      mayGoAhead: subject.mayGoAhead,
      waitsForClass: subject.official !== null,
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
  lesson: { id: string; minutes: number; picture: LessonIcon | null; title: string };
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
        isAgain: false,
        isMissed: false,
        isOpen: true,
        isStarted: false,
        key: `${subject.id}:${lesson.id}`,
        kind: "lesson",
        minutes: lesson.minutes,
        opens: { classSubjectId: subject.id, courseId, lessonId: lesson.id },
        opensOn: null,
        picture: lesson.picture,
        subject,
        title: lesson.title,
      };
}

function listMissed({ library, mine }: { library: Library; mine: MyWork }) {
  const seen = new Set<string>();
  const lately = addIsoDays({ day: mine.today, days: -LOOK_DAYS });

  return mine.awayOn
    .filter((day) => day < mine.today)
    .flatMap((day) => {
      const items = mine.subjects.flatMap((subject) => {
        const given = mine.work.filter(
          (one) =>
            one.classSubjectId === subject.id &&
            one.isGiven &&
            one.givenOn === day &&
            one.isOpen &&
            // A test they still have days for wasn't missed: it's the first thing to do.
            one.opensOn === null &&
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
      const classes = listMissedClasses({ day, library, mine });

      return fresh.length > 0 || (classes.length > 0 && day >= lately)
        ? [{ classes, day, items: fresh }]
        : [];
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

/**
 * Tests that aren't the thing to do now: one that's coming, one they may take again, and one they weren't here for
 * that only their teacher can give them.
 */
function listTests({
  mine,
  show,
}: {
  mine: MyWork;
  show: (given: readonly Given[]) => DayItem[];
}): DayItem[] {
  const isAway = new Set(mine.awayOn.filter((day) => day < mine.today));

  const isMissed = ({ dueOn, givenOn, isOpen, opensOn }: Given) =>
    !isOpen &&
    givenOn !== null &&
    isAway.has(givenOn) &&
    // They had the other days of one that was open over several.
    (opensOn === null || (dueOn !== null && isAway.has(dueOn)));

  const all = mine.work.filter(({ kind }) => kind === "test");
  const tests = all.filter(({ isDone }) => !isDone);

  const coming = tests.filter(
    (test) => !test.isOpen && !isMissed(test) && (test.dueAt ?? "") > mine.now,
  );

  return [
    ...show(all.filter(({ isDone, isOpen }) => isDone && isOpen)),
    ...show(tests.filter((test) => isMissed(test))).map((test) => ({ ...test, isMissed: true })),
    ...show(coming.toSorted(byDue)),
  ];
}

const NOTHING: StudentDay = {
  catchUp: null,
  due: [],
  isInClass: false,
  next: [],
  replies: [],
  speaking: [],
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

  const speaking = mine.subjects.flatMap((subject) =>
    subject.language && subject.courseId ? [{ courseId: subject.courseId, subject }] : [],
  );

  // A lesson they opened in a language goes on from the language itself.
  const isOwnPace = new Set(speaking.map(({ subject }) => subject.id));

  const open = mine.work.filter(
    ({ classSubjectId, id, isDone, isGiven, isOpen, isStarted, kind }) =>
      isOpen &&
      !isDone &&
      DONE_HERE.has(kind) &&
      (isGiven || (isStarted && !isOwnPace.has(classSubjectId))) &&
      !isMissed.has(id),
  );

  const top = findTop({ mine, open });
  const rest = open.filter(({ id }) => id !== top?.id).toSorted(byDue);

  const next =
    open.length > 0 || isMissed.size > 0
      ? []
      : mine.subjects.flatMap((subject) => {
          const opened = subject.language ? null : openCourse({ library, mine, subject });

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
    ).map((item) =>
      item.kind === "test"
        ? { ...item, isAgain: false, isOpen: true, opens: { resultsOf: item.key } }
        : item,
    ),
    speaking,
    tests: listTests({ mine, show }),
    top: show(top ? [top] : [])[0] ?? null,
  };
}
