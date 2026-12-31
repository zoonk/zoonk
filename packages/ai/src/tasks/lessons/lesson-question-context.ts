import { type TutorLink } from "../tutor/goal-tutor-pages";
import { type CallScopeContext } from "./call-scope-context";

/** Built on the server from stored content and the learner's records, never from client text. */
export type LessonQuestionStepContext = {
  /** False on a screen that only teaches: it has no answer the buddy must hold back. */
  answerable: boolean;
  content: unknown;
  kind: string;
  sentence: {
    explanation: string | null;
    romanization: string | null;
    sentence: string;
    translation: string;
  } | null;
  stepNumber: number;
  word: {
    pronunciation: string | null;
    romanization: string | null;
    translation: string;
    word: string;
  } | null;
};

/** What a course a company gives its people may be answered with, besides the lesson. */
export type LessonCompanyContext = {
  /** Who keeps the course right. */
  keeper: string | null;
  /** Somebody at the company said yes to each. */
  rules: { document: string | null; page: number | null; words: string }[];
};

export type LessonScopeContext = {
  answer: {
    correctAnswer: string | null;
    feedback: string | null;
    /** Null when nobody could check it, so it's neither right nor wrong. */
    isCorrect: boolean | null;
    selectedAnswer: string;
  } | null;
  chapter: { description: string | null; title: string };
  company?: LessonCompanyContext;
  course: {
    description: string | null;
    language: string;
    targetLanguage: string | null;
    title: string;
  };
  lesson: { description: string | null; kind: string; language: string; title: string | null };
  lessonSteps: LessonQuestionStepContext[];
  scope: { kind: "answer" | "lesson" | "step" };
  /** Excerpts of the official documents the lesson was written from. */
  sources?: { text: string; title: string }[];
  step: LessonQuestionStepContext | null;
  version: 1;
};

export type ChapterScopeContext = {
  chapter: { description: string; level: string; objectives: string[]; title: string };
  course: { title: string } | null;
  language: string;
  lessons: { canDo: string | null; description: string; finished: boolean; title: string }[];
  scope: { kind: "chapter" };
  version: 1;
};

type CourseOutline = {
  description: string | null;
  levels: { chapters: string[]; inPlan: boolean; level: string }[];
  targetLanguage: string | null;
  title: string;
};

type PlanScopeItem = {
  canDo: string | null;
  /** On a goal that asks one narrow question: what the lesson settles in it. */
  goalConnection?: string;
  /**
   * `lesson`, `practice` (questions on the lessons it closes), `trickster` (the Trickster's fight
   * that ends a stage), `call` (a language unit's call), `mock`, `essay`, `test` (every topic, where the plan has
   * no mocks) or `review` (the day's review).
   */
  kind: string;
  /** The stop's block while it's under way; null otherwise. */
  link?: TutorLink | null;
  minutes: number | null;
  status: string;
  title: string | null;
};

export type ExamFactsContext = {
  /** The notice's (`official`), or the likely ones until its notice is out. */
  days: { date: string; label: string | null }[];
  formats: string[];
  fromMaterial: boolean;
  name: string;
  /** Days from a published notice, not an estimate. */
  official: boolean;
  otherDates: { date: string; label: string }[];
  /** Null when the notice doesn't say. */
  questionCount: number | null;
  rules: string[];
  scoring: string | null;
  /** Where `fromLatestEdition` counts come from; null when the notice counts its own subjects. */
  questionsSource: { edition: string | null; title: string | null; url: string } | null;
  source: string | null;
  /**
   * In the notice's order. Questions are the notice's count or, when it gives none, the latest
   * edition's (`fromLatestEdition`).
   */
  subjects: {
    fromLatestEdition?: true;
    group: string | null;
    name: string;
    questions: number | null;
  }[];
};

export type PlanScopeContext = {
  /** The current stage's fight or call while it's still ahead. */
  challenges: { link: TutorLink | null }[];
  /**
   * Only on a language goal: the chapters the learner can move, by title. `ahead` has lessons to
   * do, in path order; `easier` comes from below the level they started at; `leftOut` they took
   * out.
   */
  chapters?: { ahead: string[]; easier: string[]; leftOut: string[] };
  /** Null when the plan isn't built from a course. */
  course: CourseOutline | null;
  /** Null for other goals and exams without a stored notice. */
  exam: ExamFactsContext | null;
  goal: {
    kind: string;
    target: string | null;
    /** Where the bar was, never a promise. Null when no source published one. */
    cutoff: {
      edition: string | null;
      maxScore: number;
      quota: string | null;
      score: number;
      source: string;
      target: string;
    } | null;
    targetDate: string | null;
    title: string;
    /**
     * Only when the learner chose a country for a language goal: its variety, which the buddy and
     * practice calls use, and the one lessons and their audio teach, named in English.
     */
    variety?: { chosen: string; lessons: string };
    /**
     * Only for a goal whose subject depends on a country: the country its course and lessons are
     * set in, named in English.
     */
    contentCountry?: string;
  };
  language: string;
  /** Where the learner told the app they live, named in English; absent when they haven't. */
  learnerHomeCountry?: string;
  /** Newest first, open and fixed. */
  mistakes: {
    answer: string | null;
    correctAnswer: string | null;
    fixed?: true;
    question: string;
    skill: string | null;
  }[];
  /**
   * Only on an exam goal: whether the plan brings mock exams (with Plus) or, in their place, a test
   * on every topic.
   */
  mocksInPlan?: boolean;
  stage: {
    chapters: {
      lessonsDone: number;
      lessonsKnown?: number;
      lessonsTotal: number;
      state: string;
      title: string;
    }[];
    chaptersDone: number;
    chaptersLater: number;
    lessonsDone?: number;
    lessonsTotal?: number;
    number: number;
  } | null;
  /**
   * Asked from a lesson of a goal that asks one narrow question: what that lesson settles in it.
   * Beside `screen`, never in it, since an answer shared for the screen must fit every goal.
   */
  lessonConnection?: string;
  /**
   * Private Library text is as personal as what the learner wrote and never leaves the app, a web
   * search's words included. Only `false` makes it public; a question saved before this has none.
   */
  privateContent?: boolean;
  scope: { kind: "plan" };
  /**
   * Answers may link what acts on the open goal. Absent on a screen's questions and for a goal the
   * app doesn't have open.
   */
  selectedGoal?: true;
  screen?: TutorScreenContext;
  /** Null while the plan is being built. */
  setup: {
    areas: {
      focused: boolean;
      /** Null when the whole area is focused. */
      focusPart: string | null;
      name: string;
      pastBasics: boolean;
      /** The learner wants less of it: it keeps its core, and its depth goes to other areas first. */
      reduced: boolean;
      skipped: boolean;
    }[];
    difficultyBias: string;
    /**
     * Exam goals: when mock exams come on their own (usual, weekly or off), and the mocks the
     * learner dated, each from its day (`from`) on its exam day's paper (`day`, null for one day).
     */
    mocks?: { cadence: string; turns: { day: number | null; from: string }[] };
    ownLevel: string | null;
    /** The practice that closes sets (off, less, usual, more) and the last day a dated choice holds. */
    practice?: { amount: string; until: string | null };
    /** Whether the daily review is off and the last day a dated choice holds. */
    review?: { off: boolean; until: string | null };
    /** When the plan asks for the exam's written tests: closeToExam, allAlong or halfAsOften. */
    writtenCadence: string | null;
    /** About how many lessons apart each spaced cadence asks for one; absent with no written test. */
    writtenLessonsBetween?: Record<string, number>;
    /** The written tests the plan has no lessons on, so they aren't in `areas`; absent with none. */
    writtenTests?: { name: string; skipped: boolean }[];
  } | null;
  /** The current block's stops in order, then the day's review when there is one. Null without a block. */
  today: {
    date: string;
    following?: { lessons: number; title: string } | null;
    items: PlanScopeItem[];
  } | null;
  version: 1;
};

type MockScopeRange = { high: number; low: number };

export type MockScopeContext = {
  areas: {
    correct: number;
    /** Only item response theory scales give an area an estimated range. */
    estimate: MockScopeRange | null;
    name: string;
    secondsPerQuestion: number;
    targetSecondsPerQuestion: number | null;
    total: number;
  }[];
  exam: {
    date: string;
    fullLength: boolean;
    name: string | null;
    number: number;
    scoring: string;
    scoringNote: string | null;
  };
  language: string;
  missed: {
    area: string | null;
    correctAnswer: string | null;
    explanation: string | null;
    learnerAnswer: string | null;
    number: number;
    /** `partial`: a question with several picks that earned part of its points. */
    outcome: "blank" | "partial" | "wrong";
    question: string;
    skill: string | null;
  }[];
  mistakeCauses: { cause: string | null; count: number }[];
  result: {
    blank: number;
    correct: number;
    /** The estimated score as a range; null when the exam's scoring gives none. */
    estimate: MockScopeRange | null;
    minutesUsed: number;
    plannedMinutes: number;
    total: number;
  } | null;
  scope: { kind: "mock" };
  sections: { name: string | null; questions: number }[];
  version: 1;
};

/** `notPlannedReason` says why it, or a topic, is out of the plan; null when it's in. */
export type SubjectScopeContext = {
  chapters: {
    lessonsDone: number;
    lessonsKnown?: number;
    lessonsTotal: number;
    state: string;
    title: string;
  }[];
  language: string;
  scope: { kind: "subject" };
  subject: {
    lessonsDone: number;
    lessonsKnown: number;
    lessonsTotal: number;
    name: string;
    notPlannedReason: string | null;
    /** Null when the notice doesn't say. */
    questions: number | null;
    /** `notice`: a subject of the exam's notice; `plan`: a module of the plan. */
    source: string;
  };
  topics: { name: string; notPlannedReason: string | null; status: string | null }[];
  version: 1;
};

/** `answer` is null until the learner checks it, and nothing before then gives the answer away. */
export type ItemScopeContext = {
  answer: {
    correctAnswer: string | null;
    explanation: string | null;
    isCorrect: boolean;
    learnerAnswer: string | null;
  } | null;
  language: string;
  question: { format: string; options: string[]; text: string };
  scope: { kind: "item" };
  set: string | null;
  skill: string | null;
  version: 1;
};

/** Subjects and session questions belong to a goal, so they're only asked about with its plan. */
export type TutorScreenContext =
  | CallScopeContext
  | ChapterScopeContext
  | ItemScopeContext
  | LessonScopeContext
  | MockScopeContext
  | SubjectScopeContext;

export type LessonQuestionContextSnapshot =
  | CallScopeContext
  | ChapterScopeContext
  | LessonScopeContext
  | MockScopeContext
  | PlanScopeContext;
