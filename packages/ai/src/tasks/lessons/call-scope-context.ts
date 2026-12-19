type CallRange = { high: number; low: number };

type RolePlayCallReview = {
  communication: string;
  corrections: { why: string; occurrences: { said: string; better: string }[] }[];
  kind: "call";
  pronunciation: { heard: string; word: string; respelling: string; tip: string }[];
  strength: string | null;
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
 * kept. `examTask` the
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
  objectives?: { description: string; label: string; met: boolean }[];
  result: { brainPower: number; challenge: "boss" | "finalBoss" | "weekly" | null } | null;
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
