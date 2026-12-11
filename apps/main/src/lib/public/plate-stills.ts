/**
 * The plates the public site draws: each is a real product screen captured at the width its plate
 * gives it, so the text inside is the size the product draws it, on a laptop and on a phone. The stills script reads this list, so it imports
 * nothing.
 *
 * A plate adds 8px around a capture, whose screen keeps its own 16px margin (the design's 24).
 */
/** `cut` ends a tall screen at its last line above that height, so a row's plates match. */
type PlateSize = { cut?: number; width: number };

/**
 * Where the plate shows part of a screen: `part` keeps only the elements it names (with room
 * around them), `through` keeps the screen from its top down to that element, such as a
 * lesson's question and answers without the bar under them.
 */
export type PlateSpec = {
  laptop: PlateSize;
  part?: string;
  phone: PlateSize;
  screen: string;
  through?: string;
};

const CERTIFICATE = "[data-slot=certificate-drawing]";
const LESSON_STAGE = "[data-slot=lesson-stage]";
/** A result (a lesson finished, a challenge won): its picture, title and numbers, without the bar. */
const RESULT = "[data-slot=stage-object], [data-slot=stage-title], [data-slot=stage-readouts]";
const CHALLENGE_QUESTION = "[data-slot=checkpoint-question]";

/** A five-column scene (486px): the homepage's chapters and the Solutions page. */
const SCENE = 470;
/** A twelfth-of-three cell (282px), and each half of a split six-column cell. */
const NARROW = 266;
/** A four-column cell (384px). */
const CELL = 368;
/** A six-column cell (588px). */
const WIDE = 572;
/** Every plate on a phone (350px). */
const PHONE = 334;

export const PLATES = {
  featuresCall: {
    laptop: { cut: 500, width: CELL },
    phone: { cut: 600, width: PHONE },
    screen: "call",
  },
  featuresCertificate: {
    laptop: { width: WIDE },
    part: CERTIFICATE,
    phone: { width: PHONE },
    screen: "certificate-course",
  },
  featuresDuel: {
    laptop: { width: NARROW },
    phone: { width: PHONE },
    screen: "duel",
    through: CHALLENGE_QUESTION,
  },
  featuresDuelWon: {
    laptop: { width: NARROW },
    part: RESULT,
    phone: { width: PHONE },
    screen: "duel-won",
  },
  featuresLessonDone: {
    laptop: { width: NARROW },
    part: RESULT,
    phone: { width: PHONE },
    screen: "lesson-done",
  },
  featuresLessonTry: {
    laptop: { width: NARROW },
    phone: { width: PHONE },
    screen: "lesson-try",
    through: LESSON_STAGE,
  },
  featuresLevel: {
    laptop: { cut: 400, width: NARROW },
    phone: { width: PHONE },
    screen: "level-result",
  },
  featuresMock: { laptop: { width: CELL }, phone: { width: PHONE }, screen: "mock-result" },
  featuresNotebook: {
    laptop: { cut: 360, width: CELL },
    phone: { cut: 560, width: PHONE },
    screen: "notebook",
  },
  featuresPlan: {
    laptop: { cut: 400, width: NARROW },
    phone: { width: PHONE },
    screen: "plan-exam-0",
  },
  featuresPlanMaker: {
    laptop: { width: CELL },
    phone: { width: PHONE },
    screen: "plan-career-change",
  },
  featuresReminders: { laptop: { width: NARROW }, phone: { width: PHONE }, screen: "reminders" },
  featuresReview: {
    laptop: { width: CELL },
    phone: { width: PHONE },
    screen: "review-question",
    through: LESSON_STAGE,
  },
  featuresTutor: { laptop: { width: CELL }, phone: { width: PHONE }, screen: "tutor-why" },
  featuresUnderstood: {
    laptop: { cut: 400, width: NARROW },
    phone: { width: PHONE },
    screen: "understood-biology",
  },
  featuresWorked: {
    laptop: { cut: 460, width: CELL },
    phone: { width: PHONE },
    screen: "lesson-worked",
    through: LESSON_STAGE,
  },
  featuresWriting: {
    laptop: { cut: 500, width: CELL },
    phone: { cut: 600, width: PHONE },
    screen: "writing-result",
  },
  homeCertificate: {
    laptop: { width: SCENE },
    part: CERTIFICATE,
    phone: { width: PHONE },
    screen: "certificate-course",
  },
  homeDuelWon: {
    laptop: { width: SCENE },
    part: RESULT,
    phone: { width: PHONE },
    screen: "duel-won",
  },
  homePlan: { laptop: { width: SCENE }, phone: { width: PHONE }, screen: "plan-learn-anything" },
  homeQuestion: {
    laptop: { width: SCENE },
    phone: { width: PHONE },
    screen: "lesson-try",
    through: LESSON_STAGE,
  },
  homeTutor: { laptop: { width: SCENE }, phone: { width: PHONE }, screen: "tutor-why" },
  solutionsCall: {
    laptop: { cut: 520, width: SCENE },
    phone: { cut: 600, width: PHONE },
    screen: "call",
  },
  solutionsCustomers: {
    laptop: { width: SCENE },
    phone: { width: PHONE },
    screen: "lesson-customers",
    through: LESSON_STAGE,
  },
  solutionsDone: {
    laptop: { width: SCENE },
    part: RESULT,
    phone: { width: PHONE },
    screen: "lesson-done",
  },
  solutionsMockReview: { laptop: { width: SCENE }, phone: { width: PHONE }, screen: "mock-review" },
  solutionsSql: {
    laptop: { width: SCENE },
    phone: { width: PHONE },
    screen: "lesson-sql",
    through: LESSON_STAGE,
  },
  solutionsUnderstood: {
    laptop: { width: SCENE },
    phone: { width: PHONE },
    screen: "understood-notes",
  },
} as const satisfies Record<string, PlateSpec>;

export type PlateName = keyof typeof PLATES;

/** A capture's name in the stills manifest, from its width: `w470`. */
export function getPlateCrop({ width }: Pick<PlateSize, "width">): `w${number}` {
  return `w${width}`;
}
