import { randomUUID } from "node:crypto";
import { certificateOf } from "./files-of";
import { placeAt } from "./given-course";
import { type Persona, SAID_ID, type TeamsWorld } from "./teams-world";

export type OwnCase = {
  /** Asked by whoever it's about. */
  input: (world: TeamsWorld, persona: Persona) => Record<string, unknown>;
  /** Whether it names something that somebody else has too, so a colleague's id can be tried. */
  isAboutTheirs: boolean;
};

/** Any of these about a run: a colleague's isn't there. */
function aboutRun(more: () => Record<string, unknown> = () => ({})): OwnCase {
  return {
    input: ({ practice }, persona) => ({ runId: practice.runOf(persona), ...more() }),
    isAboutTheirs: true,
  };
}

type More = (world: TeamsWorld) => Record<string, unknown>;

/** The course somebody gave them, and one lesson of it. */
function aboutCourse(more: More = () => ({})): OwnCase {
  return {
    input: (world, persona) => ({ ...more(world), givenId: world.refunds.workOf(persona) }),
    isAboutTheirs: true,
  };
}

function aboutLesson(more: More = () => ({})): OwnCase {
  return aboutCourse((world) => ({ ...more(world), lessonId: world.refunds.lessons[0]?.id }));
}

export const OWN_CASES: Partial<Record<string, OwnCase>> = {
  answerLesson: aboutLesson(({ refunds }) => ({
    answer: { kind: "check", optionId: "a" },
    attemptId: randomUUID(),
    round: 1,
    stepId: refunds.lessons[0]?.steps[1]?.id,
    version: 1,
  })),
  answerQuestionToMe: {
    input: ({ questionTo }, persona) => ({ answer: "By phone.", questionId: questionTo(persona) }),
    isAboutTheirs: true,
  },
  answerReturn: {
    input: ({ partOf, refunds }, persona) => ({
      answer: { kind: "check", optionId: "a" },
      attemptId: randomUUID(),
      partId: partOf(persona),
      stepId: refunds.lessons[0]?.steps[1]?.id,
    }),
    isAboutTheirs: true,
  },
  askAboutTraining: {
    input: ({ forklifts, people }) => ({
      showsName: true,
      toId: people.elena.id,
      trainingId: forklifts.trainingId,
      words: "Who checks the brakes?",
    }),
    isAboutTheirs: false,
  },
  claimPracticeLine: aboutRun(() => ({ requestId: randomUUID(), text: "When do you need it?" })),
  claimPracticeReview: aboutRun(),
  countAlone: aboutCourse(),
  dropPracticeLine: aboutRun(() => ({ position: 1 })),
  endPractice: aboutRun(),
  finishLesson: aboutLesson(() => ({ round: 1, version: 1 })),
  goBackInPractice: aboutRun(() => ({ position: 1 })),
  keepClock: aboutLesson(() => ({ state: "running" })),
  keepPlace: aboutLesson(({ refunds }) => ({
    place: placeAt(refunds.lessons[0]?.steps[1]?.id ?? ""),
    round: 1,
    version: 1,
  })),
  openLesson: aboutLesson(() => ({ version: 1 })),
  readPracticeForModel: aboutRun(),
  savePracticeAnswer: aboutRun(() => ({ requestId: SAID_ID, words: "Saturday." })),
  savePracticeReview: aboutRun(() => ({
    positions: [],
    review: { moment: 1, note: null, title: "Diane left", tryThis: "Ask what would work." },
  })),
  sayItHelped: aboutCourse(() => ({ helped: true })),
  seeAnswer: {
    input: ({ noteOf }, persona) => ({ id: noteOf(persona), kind: "note" }),
    isAboutTheirs: true,
  },
  seeCourse: aboutCourse(),
  seeLesson: aboutLesson(),
  seeMyCertificates: { input: () => ({}), isAboutTheirs: false },
  seeMyCourses: { input: () => ({}), isAboutTheirs: false },
  seeMyPlace: { input: () => ({}), isAboutTheirs: false },
  seeMyProofFolder: { input: () => ({}), isAboutTheirs: false },
  seeMyWork: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seePractice: aboutRun(),
  seeQuestionsToMe: { input: () => ({}), isAboutTheirs: false },
  seeReturns: { input: () => ({}), isAboutTheirs: false },
  seeToday: { input: () => ({}), isAboutTheirs: false },
  seeWhatsLeft: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  sendCertificate: {
    input: ({ organizationId, people }, persona) => ({
      said: { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null },
      url: certificateOf({ organizationId, personId: people[persona].id }),
    }),
    isAboutTheirs: false,
  },
  settlePracticeLine: aboutRun(() => ({ danger: null, heard: null, requestId: SAID_ID })),
  signPolicy: {
    input: ({ refunds }, persona) => ({
      how: "tap",
      name: "Somebody",
      textHash: "other words",
      workId: refunds.workOf(persona),
    }),
    isAboutTheirs: true,
  },
  startLanguage: {
    input: ({ languageOf }, persona) => ({ workId: languageOf(persona) }),
    isAboutTheirs: true,
  },
  startPractice: {
    input: ({ practice }) => ({
      channel: "colleague",
      isHard: false,
      situationId: practice.situationId,
      workId: null,
    }),
    isAboutTheirs: false,
  },
  tickWork: { input: ({ taskOf }, persona) => ({ workId: taskOf(persona) }), isAboutTheirs: true },
};
