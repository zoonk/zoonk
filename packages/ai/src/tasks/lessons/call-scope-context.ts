type CallRange = { high: number; low: number };

/**
 * `note` is the review's on a goal they missed: `said` copies their closest attempt word for word
 * (null when there was none), `better` is an example to try. Null when the goal was met, and on
 * calls reviewed before notes were written.
 */
export type CallObjectiveContext = {
  description: string;
  label: string;
  met: boolean;
  note: { better: string; said: string | null; why: string } | null;
};

/** Only `wentWell` and `improve.said` copy the learner's words; `better` and `tip` are examples. */
type RolePlayCallReview = {
  encouragement: string;
  improve: { better: string; said: string; why: string } | null;
  kind: "call";
  pronunciation: { respelling: string; tip: string; word: string }[];
  wentWell: string[];
};

/** Estimates on the exam's band scale, never an official score. */
type SpeakingMockCallReview = {
  criteria: { estimate: CallRange; evidence: string; name: string; tip: string }[];
  exam: string;
  focus: string;
  kind: "speakingMock";
  overall: CallRange;
  scale: { max: number; min: number };
};

/**
 * Each criterion's estimate against the exam's level (`standing`). `heard` is false when they only
 * typed; `brief` is true when they said too little to judge well.
 */
type ExamTaskCallReview = {
  brief: boolean;
  criteria: {
    /** A band range or the points it gives, of `max`; a letter range has A as best. */
    estimate:
      | (CallRange & { display: "band" | "points"; max: number })
      | { display: "letter"; high: string; low: string };
    evidence: string;
    name: string;
    standing: "at" | "below" | "near";
    tip: string;
  }[];
  focus: string;
  heard: boolean;
  kind: "examSpeaking";
};

/**
 * A call the learner finished, as its result shows it; the call's audio and transcript are never
 * kept. `result` holds the stars and pass of a role-play (`practice`, `checkpoint`); `examTask` the
 * exam task an `examSpeaking` call practiced. `review` is null when the call has none.
 */
export type CallScopeContext = {
  call: {
    kind: "checkpoint" | "examSpeaking" | "practice" | "speakingMock";
    level: string;
    minutes: number;
    spokenSeconds: number;
    targetLanguage: string;
    targetRegion: string | null;
    title: string;
    unit: string | null;
    usedHelp: boolean;
  };
  examTask: {
    card: {
      instructions: string[];
      /** What each of the card's photos shows, in the card's order (a task can ask to compare them). */
      photos: string[];
      prompts: string[];
      summary: string;
      table: { columns: string[]; rows: string[][]; title: string } | null;
      text: { body: string; title: string } | null;
    };
    exam: string;
    level: string;
    task: { brief: string | null; name: string; role: "examiner" | "partner" };
  } | null;
  language: string;
  objectives: CallObjectiveContext[];
  result: {
    brainPower: number;
    challenge: "boss" | "finalBoss" | "weekly" | null;
    passed: boolean;
    stars: { everyGoal: boolean; withoutHelp: boolean };
  } | null;
  review: ExamTaskCallReview | RolePlayCallReview | SpeakingMockCallReview | null;
  scenario: {
    character: { name: string; place: string; role: string };
    hints: string[];
    openingLine: string;
    situation: string;
  };
  scope: { kind: "call" };
  version: 1;
};
