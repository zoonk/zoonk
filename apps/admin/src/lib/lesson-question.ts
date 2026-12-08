import {
  type GoalKind,
  type LessonQuestionContextKind,
  type TutorThreadKind,
} from "@zoonk/db/enums";

type AdminCourseRef = { id: string; title: string };

type GoalRef = { kind: GoalKind; title: string };

type ChapterRef = { homeCourse: AdminCourseRef | null; title: string };

type QuestionThreadPlace = {
  chapter: ChapterRef | null;
  goal: GoalRef | null;
  itemId: string | null;
  kind: TutorThreadKind;
  languageConversation: { titleSnapshot: string } | null;
  libraryLesson: { homeChapter: ChapterRef | null; id: string; title: string } | null;
  mockExam: { goal: GoalRef | null } | null;
  subjectGoal: GoalRef | null;
  user: { id: string };
};

/**
 * Where a learner asked: a lesson or a practice question links to its page, and a goal's plan,
 * subject or mock exam to the learner's plan; a chapter names its course, and a call its title,
 * since a practice call can have no goal. `title` is null once it was removed.
 */
export type AdminQuestionPlace = {
  chapterTitle: string | null;
  course: AdminCourseRef | null;
  goalKind: GoalKind | null;
  href: string | null;
  label: "Call" | "Chapter" | "Goal" | "Lesson" | "Practice question";
  title: string | null;
};

const CONTEXT_LABELS: Record<Exclude<LessonQuestionContextKind, "answer" | "step">, string> = {
  call: "A call's result",
  chapter: "The whole chapter",
  item: "The practice question",
  lesson: "The whole lesson",
  mock: "A mock exam",
  plan: "Their plan",
  subject: "A subject in their plan",
};

export function getAdminQuestionContextLabel({
  contextKind,
  stepNumber,
}: {
  contextKind: LessonQuestionContextKind;
  stepNumber: number | null;
}) {
  if (contextKind === "answer") {
    return stepNumber ? `Their answer on screen ${stepNumber}` : "Their answer";
  }

  if (contextKind === "step") {
    return stepNumber ? `Screen ${stepNumber}` : "A screen";
  }

  return CONTEXT_LABELS[contextKind];
}

const NO_PLACE = { chapterTitle: null, course: null, goalKind: null } as const;

function getThreadGoal(thread: QuestionThreadPlace): GoalRef | null {
  if (thread.kind === "subject") {
    return thread.subjectGoal;
  }

  if (thread.kind === "mock") {
    return thread.mockExam?.goal ?? null;
  }

  return thread.goal;
}

function getLessonPlace(lesson: QuestionThreadPlace["libraryLesson"]): AdminQuestionPlace {
  return {
    chapterTitle: lesson?.homeChapter?.title ?? null,
    course: lesson?.homeChapter?.homeCourse ?? null,
    goalKind: null,
    href: lesson ? `/lessons/${lesson.id}` : null,
    label: "Lesson",
    title: lesson?.title ?? null,
  };
}

function getChapterPlace(chapter: ChapterRef | null): AdminQuestionPlace {
  return {
    ...NO_PLACE,
    course: chapter?.homeCourse ?? null,
    href: null,
    label: "Chapter",
    title: chapter?.title ?? null,
  };
}

function getItemPlace(itemId: string | null): AdminQuestionPlace {
  return {
    ...NO_PLACE,
    href: itemId ? `/items/${itemId}` : null,
    label: "Practice question",
    title: itemId ? "Open it" : null,
  };
}

export function getAdminQuestionPlace({
  goal,
  thread,
}: {
  goal: GoalRef | null;
  thread: QuestionThreadPlace;
}): AdminQuestionPlace {
  if (thread.kind === "lesson") {
    return getLessonPlace(thread.libraryLesson);
  }

  if (thread.kind === "chapter") {
    return getChapterPlace(thread.chapter);
  }

  if (thread.kind === "item") {
    return getItemPlace(thread.itemId);
  }

  if (thread.kind === "call") {
    return {
      ...NO_PLACE,
      href: null,
      label: "Call",
      title: thread.languageConversation?.titleSnapshot ?? null,
    };
  }

  const placeGoal = getThreadGoal(thread) ?? goal;

  return {
    ...NO_PLACE,
    goalKind: placeGoal?.kind ?? null,
    href: placeGoal ? `/users/${thread.user.id}?tab=plan` : null,
    label: "Goal",
    title: placeGoal?.title ?? null,
  };
}
