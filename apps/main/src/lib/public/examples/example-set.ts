type ExamDayRow = {
  detail: string;
  kind: "essay" | "lesson" | "practice" | "review";
  minutes: number;
  title: string;
};

type MockScore = { label: string; range: string };

/** The goal box's example, with the month of the exam's next sitting. */
type DatedExamGoal = {
  /** Its researched exam days come first while the Library course is published. */
  course?: { brandSlug: string; courseSlug: string };
  /** Gets the exam month's name; a language that inflects it ("w maju") writes the month itself. */
  goal: (month: string) => string;
  /** Published sittings in order; after the last one, later years keep its weekday until the list is updated. */
  sittings: readonly [string, ...string[]];
  /** An IANA zone; the example counts days from today there. */
  timeZone: string;
};

/** The goal box's example, for exams with no shared date, like concursos. */
type UndatedExamGoal = { goal: string };

/** One country's exam, written in the page's language, since only that page shows it. */
type ExamExample = (DatedExamGoal | UndatedExamGoal) & {
  day: readonly [ExamDayRow, ExamDayRow, ExamDayRow, ExamDayRow];
  /** How people there say they want it, such as "Passar no concurso": the headline's first goal and the example plan's name. */
  headline: string;
  mock: {
    firm: readonly string[];
    /** How long the real exam runs, when the country's exam has one length. */
    minutes?: number;
    mistakes: number;
    name: string;
    /** How many questions it has, in the page's own words: "98 questions". */
    questions?: string;
    review: readonly string[];
    scores: readonly [MockScore, ...MockScore[]];
    /** The whole exam's estimated range, for an exam scored as a total of its sections. */
    total?: string;
  };
  /** A dozen or more of the exam's real topics, the first ones most often met, for a heap of everything at once. */
  topics: readonly string[];
};

export type DatedExamExample = Extract<ExamExample, { sittings: unknown }>;

type CareerTopic = { lessons: number; title: string };

/** A career change people there make, as a plan that skipped its first topic and starts the next one today. */
type CareerExample = {
  /** Written to follow the goal box's "I want to". */
  goal: string;
  name: string;
  skipped: string;
  topics: readonly [CareerTopic, CareerTopic, CareerTopic, CareerTopic, CareerTopic];
};

type TopicExample = {
  chapters: readonly [string, string, string, string, string];
  laterChapters: number;
  name: string;
  /** This subject and two more like it, opening the section's lead: "Física quântica, história da arte, como funciona a bolsa de valores". */
  subjects: string;
};

/**
 * Home's examples beside the exam's (`exam.goal`) and the career change's (`career.goal`), one for
 * each Solutions page. Each is written to follow the goal box's "I want to", for this country.
 */
type GoalExamples = {
  /** Something people there learn out of curiosity: the Any subject page's course. */
  anything: string;
  /** A first step in their own business, taught as a skill and never promised as a result. */
  business: string;
  /** A language other than the page's own, for the situations of `move`. */
  language: string;
  /** A school or university exam in a subject, not a national exam. */
  school: string;
};

export type ExampleSet = {
  career: CareerExample;
  exam: ExamExample;
  /** The exams people there study for, ending with a school test, as examples of "any exam": "concurso, Enem, OAB, vestibular ou prova da escola". */
  exams: string;
  goals: GoalExamples;
  /** A page never suggests learning the language it's written in, so English pages move to Mexico City to speak Spanish. */
  move: "london" | "mexico-city";
  topic: TopicExample;
};
