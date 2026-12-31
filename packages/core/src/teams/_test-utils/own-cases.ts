import { randomUUID } from "node:crypto";
import { type OwnCase } from "./capability-case";
import { certificateOf } from "./files-of";
import { placeAt } from "./given-course";
import { OWN_PATH_CASES } from "./path-cases";
import { PRACTICE_OWN_CASES } from "./practice-cases";
import { type TeamsWorld } from "./teams-world";

type More = (world: TeamsWorld) => Record<string, unknown>;

function aboutCourse(more: More = () => ({})): OwnCase {
  return {
    input: (world, persona) => ({ ...more(world), givenId: world.refunds.workOf(persona) }),
    isAboutTheirs: true,
  };
}

function aboutLesson(more: More = () => ({})): OwnCase {
  return aboutCourse((world) => ({ ...more(world), lessonId: world.refunds.lessons[0]?.id }));
}

function aboutNote(more: More = () => ({})): OwnCase {
  return {
    input: (world, persona) => ({ ...more(world), noteId: world.askedOf(persona) }),
    isAboutTheirs: true,
  };
}

export const OWN_CASES: Partial<Record<string, OwnCase>> = {
  ...OWN_PATH_CASES,
  ...PRACTICE_OWN_CASES,
  answerLesson: aboutLesson(({ refunds }) => ({
    answer: { kind: "check", optionId: "a" },
    attemptId: randomUUID(),
    round: 1,
    stepId: refunds.lessons[0]?.steps[1]?.id,
    version: 1,
  })),
  answerNote: aboutNote(() => ({ answer: "You're right, I changed it." })),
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
      noteId: randomUUID(),
      showsName: true,
      toId: people.elena.id,
      trainingId: forklifts.trainingId,
      words: "Who checks the brakes?",
    }),
    isAboutTheirs: false,
  },
  askForLesson: aboutLesson(),
  countAlone: aboutCourse(),
  finishLesson: aboutLesson(() => ({ round: 1, version: 1 })),
  keepClock: aboutLesson(() => ({ state: "running" })),
  keepPlace: aboutLesson(({ refunds }) => ({
    place: placeAt(refunds.lessons[0]?.steps[1]?.id ?? ""),
    round: 1,
    version: 1,
  })),
  listNotes: { input: () => ({}), isAboutTheirs: false },
  markNoticeRead: {
    input: () => ({ language: "en", version: "an older one", words: "What it sees of you." }),
    isAboutTheirs: false,
  },
  openLesson: aboutLesson(() => ({ version: 1 })),
  openNotePhoto: { input: () => ({ fileName: "tape.jpg" }), isAboutTheirs: false },
  pickFace: { input: () => ({ face: "fern" }), isAboutTheirs: false },
  pickLanguage: { input: () => ({ language: "en" }), isAboutTheirs: false },
  saveGivenLesson: aboutLesson(() => ({ saved: true })),
  saveMark: aboutLesson(({ refunds }) => ({
    attemptId: randomUUID(),
    isCorrect: true,
    round: 1,
    score: 1,
    stepId: refunds.lessons[0]?.steps[1]?.id,
    version: 1,
  })),
  sayItHelped: aboutCourse(() => ({ helped: true })),
  sayItsWrong: aboutLesson(() => ({
    noteId: randomUUID(),
    showsName: true,
    words: "It's the paper tape now.",
  })),
  sayWordsRead: {
    input: ({ refunds }, persona) => ({ textHash: "other words", workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  searchOwn: { input: () => ({ search: "refunds" }), isAboutTheirs: false },
  seeAnswer: {
    input: ({ noteOf }, persona) => ({ id: noteOf(persona), kind: "note" }),
    isAboutTheirs: true,
  },
  seeCompanyWords: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seeCourse: aboutCourse(),
  seeLeaving: { input: () => ({}), isAboutTheirs: false },
  seeLesson: aboutLesson(),
  seeLessonFile: { input: () => ({ pathname: "images/nobody/none.webp" }), isAboutTheirs: false },
  seeLessonToCome: aboutLesson(),
  seeMyCertificates: { input: () => ({}), isAboutTheirs: false },
  seeMyCourses: { input: () => ({}), isAboutTheirs: false },
  seeMyProofFolder: { input: () => ({}), isAboutTheirs: false },
  seeNote: aboutNote(),
  seeNotePhoto: aboutNote(),
  seeNotice: { input: () => ({}), isAboutTheirs: false },
  seeQuestionsToMe: { input: () => ({}), isAboutTheirs: false },
  seeReturns: { input: () => ({}), isAboutTheirs: false },
  seeToday: { input: () => ({}), isAboutTheirs: false },
  seeWhatsLeft: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seeWhoKeeps: aboutCourse(),
  sendCertificate: {
    input: ({ organizationId, people }, persona) => ({
      said: { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null },
      url: certificateOf({ organizationId, personId: people[persona].id }),
    }),
    isAboutTheirs: false,
  },
  signPolicy: {
    input: ({ refunds }, persona) => ({
      how: "tap",
      name: "Somebody",
      textHash: "other words",
      workId: refunds.workOf(persona),
    }),
    isAboutTheirs: true,
  },
  startHelp: aboutLesson(() => ({ requestId: randomUUID(), stepId: null, version: 1 })),
  startLanguage: {
    input: ({ languageOf }, persona) => ({ workId: languageOf(persona) }),
    isAboutTheirs: true,
  },
  startMark: aboutLesson(({ refunds }) => ({
    attemptId: randomUUID(),
    isKnown: false,
    round: 1,
    stepId: refunds.lessons[0]?.steps[1]?.id,
    version: 1,
  })),
  startReadingPhoto: {
    input: ({ organizationId, people }, persona) => ({
      url: certificateOf({ organizationId, personId: people[persona].id }),
    }),
    isAboutTheirs: true,
  },
  tickWork: { input: ({ taskOf }, persona) => ({ workId: taskOf(persona) }), isAboutTheirs: true },
};
