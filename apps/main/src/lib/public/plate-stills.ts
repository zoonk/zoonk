import {
  FEATURE_PLATES,
  PHONE,
  PRACTICE,
  TEST_RESULT,
  WORD_BANK,
} from "./plate-stills-features.ts";

/**
 * The plates the public site draws: each is a real product screen captured at the width its plate
 * gives it, so the text inside is the size the product draws it, on a laptop and on a phone. The stills script reads this list, so it imports
 * nothing.
 *
 * A plate adds 8px around a capture, whose screen keeps its own 16px margin (the design's 24).
 */
/**
 * `cut` ends a tall screen at its last line above that height, so a row's plates match. `as` names
 * a capture apart from another plate's of the same screen and size that shows something else.
 */
type PlateSize = { as?: string; cut?: number; height?: number; through?: string; width: number };

/**
 * Where the plate shows part of a screen: `part` keeps only the elements it names (with room
 * around them), `through` keeps the screen from its top down to that element, such as a
 * lesson's question and answers without the bar under them. `pinned` names a piece the screen
 * holds at its foot, such as a lesson's word bank, which the capture brings up under what comes
 * before it, so no blank band is left between them.
 */
export type PlateSpec = {
  laptop: PlateSize;
  part?: string;
  pinned?: string;
  /** On a 393px phone. A larger phone gets the same plate wider (`getPlateSizes`). */
  phone: PlateSize;
  screen: string;
  /**
   * From 36rem to 64rem, where plates take the whole one-column width (drawn a little smaller under
   * 40rem), or less when the screen is narrower, since a plate never stretches its capture.
   */
  tablet: PlateSize;
  through?: string;
};

const CERTIFICATE = "[data-slot=certificate-drawing]";
const LESSON_STAGE = "[data-slot=lesson-stage]";
/** A result (a lesson finished, a challenge won): its picture, title and numbers, without the bar. */
const RESULT = "[data-slot=stage-object] > *, [data-slot=stage-title], [data-slot=stage-readouts]";

const SKETCH_RESULT = {
  part: `${PRACTICE}, [data-slot=interactive-step-layout] > *, [data-slot=verdict-bar]`,
  pinned: "[data-slot=verdict-reason]",
};

const CHALLENGE_QUESTION = "[data-slot=checkpoint-question]";

/** A five-column scene (486px): the homepage's chapters and the Solutions page. */
const SCENE = 470;
/** A twelfth-of-three cell (282px), and each half of a split six-column cell. */
const NARROW = 266;
/** A four-column cell (384px). */
const CELL = 368;
/** A six-column cell (588px). */
const WIDE = 572;
/** A plate on the Solutions rail on a phone, which indents its rows by 28px. */
const PHONE_RAIL = 309;
/** A plate on a tablet: the whole 640px column. */
const TABLET = 624;
/** A plate on the Solutions rail on a tablet, which indents its rows by 28px. */
const TABLET_RAIL = 596;

/** A plate on a laptop at `laptop`, and across the whole column on a tablet and a phone. */
function plate<const Extra extends Partial<Omit<PlateSpec, "laptop" | "screen">>>(
  screen: string,
  laptop: PlateSize,
  extra?: Extra,
) {
  return { laptop, phone: { width: PHONE }, screen, tablet: { width: TABLET }, ...extra };
}

export const PLATES = {
  ...FEATURE_PLATES,
  anythingCertificate: plate("certificate-physics", { width: WIDE }, { part: CERTIFICATE }),
  anythingDuel: plate("duel", { width: SCENE }, { through: CHALLENGE_QUESTION }),
  anythingLight: plate("lesson-light", { width: SCENE }, { through: LESSON_STAGE }),
  anythingReminders: plate("reminders-anything", { width: WIDE }),
  anythingTutor: plate("tutor-light", { width: SCENE }),
  businessBudget: plate("lesson-budget", { width: SCENE }, { part: PRACTICE }),
  businessMaterial: plate("understood-marketing", { width: SCENE }),
  businessPlan: plate("plan-grow-your-business", { width: SCENE }),
  businessTutor: plate("tutor-customers", { width: SCENE }),
  careerPlan: plate("plan-career-change", { width: SCENE }),
  careerSql: plate("lesson-sql", { width: SCENE }, { through: LESSON_STAGE }),
  careerTestOut: plate(
    "test-out",
    { cut: 200, width: SCENE },
    { phone: { cut: 200, width: PHONE }, tablet: { cut: 200, width: TABLET } },
  ),
  careerTutor: plate("tutor-sql", { width: WIDE }),
  examMock: plate("mock-result", { width: SCENE }),
  examNotebook: plate("notebook", { through: "[data-slot=mistake-entry]", width: SCENE }),
  examPlan: plate("plan-exam-0", { width: SCENE }),
  examQuestion: plate("exam-question", { width: SCENE }, { through: LESSON_STAGE }),
  examReview: plate("review-exam", { width: CELL }, { through: LESSON_STAGE }),
  examSpeaking: plate(
    "call-speaking-task",
    { cut: 320, width: CELL },
    { phone: { cut: 320, width: PHONE }, tablet: { cut: 320, width: TABLET } },
  ),
  examTutor: plate("tutor-practice", { width: CELL }),
  examWorked: plate("lesson-worked", { width: SCENE }, { through: LESSON_STAGE }),
  featuresCall: {
    laptop: { cut: 500, width: NARROW },
    phone: { cut: 600, width: PHONE },
    screen: "call",
    tablet: { cut: 600, width: TABLET },
  },
  featuresCertificate: {
    laptop: { width: WIDE },
    part: CERTIFICATE,
    phone: { width: PHONE },
    screen: "certificate-course",
    tablet: { width: TABLET },
  },
  featuresDuel: {
    laptop: { width: NARROW },
    phone: { width: PHONE },
    screen: "duel",
    tablet: { width: TABLET },
    through: CHALLENGE_QUESTION,
  },
  featuresDuelWon: {
    laptop: { width: NARROW },
    part: RESULT,
    phone: { width: PHONE },
    screen: "duel-won",
    tablet: { width: TABLET },
  },
  featuresLessonDone: {
    laptop: { width: NARROW },
    part: RESULT,
    phone: { width: PHONE },
    screen: "lesson-done",
    tablet: { width: TABLET },
  },
  featuresLessonTry: {
    laptop: { width: NARROW },
    part: PRACTICE,
    phone: { width: PHONE },
    screen: "lesson-try",
    tablet: { width: TABLET },
  },
  featuresLevel: {
    laptop: { cut: 400, width: NARROW },
    phone: { width: PHONE },
    screen: "level-result",
    tablet: { width: TABLET },
    through: TEST_RESULT,
  },
  featuresMock: {
    laptop: { width: NARROW },
    phone: { width: PHONE },
    screen: "mock-result",
    tablet: { width: TABLET },
  },
  featuresNotebook: FEATURE_PLATES.mistakeHeroNotebook,
  featuresPlan: {
    laptop: { cut: 400, width: NARROW },
    phone: { width: PHONE },
    screen: "plan-exam-0",
    tablet: { width: TABLET },
  },
  featuresPlanMaker: {
    laptop: { width: CELL },
    phone: { width: PHONE },
    screen: "plan-career-change",
    tablet: { width: TABLET },
  },
  featuresPractice: plate("lesson-map", { width: NARROW }, { part: PRACTICE }),
  featuresReminders: {
    laptop: { width: NARROW },
    phone: { width: PHONE },
    screen: "reminders",
    tablet: { width: TABLET },
  },
  featuresReview: plate("review-school", { width: CELL }, { through: LESSON_STAGE }),
  featuresTutor: {
    laptop: { width: CELL },
    phone: { width: PHONE },
    screen: "tutor-why",
    tablet: { width: TABLET },
  },
  featuresUnderstood: plate("understood-biology", {
    through: "[data-slot=demo-content] ul",
    width: NARROW,
  }),
  featuresWorked: {
    laptop: { cut: 392, width: CELL },
    phone: { width: PHONE },
    screen: "lesson-worked",
    tablet: { width: TABLET },
    through: LESSON_STAGE,
  },
  featuresWriting: { ...FEATURE_PLATES.writingHeroResult, laptop: { width: NARROW } },
  homeCertificate: {
    laptop: { width: SCENE },
    part: CERTIFICATE,
    phone: { width: PHONE },
    screen: "certificate-course",
    tablet: { width: TABLET },
  },
  homeDuelWon: {
    laptop: { width: SCENE },
    part: RESULT,
    phone: { width: PHONE },
    screen: "duel-won",
    tablet: { width: TABLET },
  },
  homePlan: {
    laptop: { width: SCENE },
    phone: { width: PHONE },
    screen: "plan-learn-anything",
    tablet: { width: TABLET },
  },
  languageCertificate: plate("certificate-language", { width: WIDE }, { part: CERTIFICATE }),
  languageDialogue: plate(
    "lesson-dialogue",
    { width: SCENE },
    { pinned: WORD_BANK, through: LESSON_STAGE },
  ),
  languageFeedback: plate(
    "call-feedback",
    { cut: 360, width: SCENE },
    { phone: { cut: 360, width: PHONE }, tablet: { cut: 360, width: TABLET } },
  ),
  languageLevel: plate("level-result", { width: SCENE }, { through: TEST_RESULT }),
  languageReminders: plate("reminders-language", { width: WIDE }),
  languageWriting: plate("writing-target", { width: SCENE }),
  mistakeWide: plate("mistake", { width: WIDE }, { through: LESSON_STAGE }),
  practiceMap: plate("lesson-map", { width: CELL }, { part: PRACTICE }),
  practicePiano: plate("lesson-piano", { width: SCENE }, { part: PRACTICE }),
  practiceRods: plate("lesson-rods", { width: SCENE }, { part: PRACTICE }),
  practiceSketch: plate("lesson-sketch", { width: SCENE }, SKETCH_RESULT),
  practiceSpeech: plate(
    "lesson-speech",
    { width: SCENE },
    { part: "[data-slot=interactive-step-layout] > *" },
  ),
  reviewWide: plate("review-question", { width: WIDE }, { through: LESSON_STAGE }),
  schoolMaterial: plate("understood-school", { width: SCENE }),
  schoolMock: plate("mock-review-school", { width: SCENE }),
  schoolPlan: plate("plan-school-and-college", { width: SCENE }),
  schoolReview: plate("review-school", { width: WIDE }, { through: LESSON_STAGE }),
  schoolTutor: plate("tutor-school", { width: WIDE }),
  schoolWriting: plate("writing-structure", { width: SCENE }),
  solutionsCall: {
    laptop: { cut: 520, width: SCENE },
    phone: { cut: 600, width: PHONE_RAIL },
    screen: "call",
    tablet: { cut: 600, width: TABLET_RAIL },
  },
  solutionsCustomers: {
    laptop: { width: SCENE },
    phone: { width: PHONE_RAIL },
    screen: "lesson-customers",
    tablet: { width: TABLET_RAIL },
    through: LESSON_STAGE,
  },
  solutionsDone: {
    laptop: { width: SCENE },
    part: RESULT,
    phone: { width: PHONE_RAIL },
    screen: "lesson-done",
    tablet: { width: TABLET_RAIL },
  },
  solutionsMockReview: {
    laptop: { width: SCENE },
    phone: { width: PHONE_RAIL },
    screen: "mock-review",
    tablet: { width: TABLET_RAIL },
  },
  solutionsSql: {
    laptop: { width: SCENE },
    phone: { width: PHONE_RAIL },
    screen: "lesson-sql",
    tablet: { width: TABLET_RAIL },
    through: LESSON_STAGE,
  },
  solutionsUnderstood: {
    laptop: { width: SCENE },
    phone: { width: PHONE_RAIL },
    screen: "understood-school",
    tablet: { width: TABLET_RAIL },
  },
} as const satisfies Record<string, PlateSpec>;

export type PlateName = keyof typeof PLATES;

/** The widest phone a plate's `phone` capture fills, and the widest its larger one does. */
export const PHONE_WIDTH = 393;
const LARGE_PHONE_WIDTH = 440;

/**
 * Every size a plate is captured at. A phone has two: its plate is the phone's width less the
 * page's margins, so `phone` fills a 393px phone and `largePhone` a 440px one. A phone between
 * them draws the larger capture a little smaller, never a smaller one stretched.
 */
export function getPlateSizes({ laptop, phone, tablet }: PlateSpec) {
  const largePhone = { ...phone, width: phone.width + LARGE_PHONE_WIDTH - PHONE_WIDTH };
  return { laptop, largePhone, phone, tablet };
}

type SizeCrop = `w${number}` | `w${number}x${number}`;
export type PlateCrop = SizeCrop | `${SizeCrop}-${string}`;

/**
 * A capture's name in the stills manifest, from its size: `w470`, `w470x400` when it's cut, and
 * `w470-page` when the size names it.
 */
export function getPlateCrop({ as, cut, width }: PlateSize): PlateCrop {
  const size: SizeCrop = cut ? `w${width}x${cut}` : `w${width}`;
  return as ? `${size}-${as}` : size;
}
