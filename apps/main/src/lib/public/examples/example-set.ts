/** The few lessons a plan gives at once: what they teach, their titles, and what comes after them. */
export type ExampleLessons = {
  next: string;
  title: string;
  titles: readonly [string, string, string];
};

type MockSection = { correct: number; name: string; questions: number };

/** One country's exam, written in the page's language, since only that page shows it. */
type ExamExample = {
  /** Written to follow the goal box's "I want to", with no date or duration. */
  goal: string;
  label: string;
  lessons: ExampleLessons;
  mock?: { sections: readonly MockSection[]; wrongPenalty: number };
  more: readonly [string, string];
};

type CareerExample = {
  /** Written to follow the goal box's "I want to". */
  goal: string;
  /** The topic the example plan opens on and the one after it. */
  topics: readonly [string, string];
};

type TopicExample = { chapters: readonly [string, string, string, string, string]; name: string };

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
  /** What people there are billed in, so a page's first price is most of its readers' own. */
  currency: string;
  exam: ExamExample;
  /** The exams people there study for, ending with a school test, as examples of "any exam": "concurso, Enem, OAB, vestibular ou prova da escola". */
  exams: string;
  goals: GoalExamples;
  /** A page never suggests learning the language it's written in, so English pages move to Mexico City to speak Spanish. */
  move: "london" | "mexico-city";
  topic: TopicExample;
  writing: { goal: string; lessons: ExampleLessons };
};
