import { type PlateSpec } from "./plate-stills.ts";

/*
 * The tool and feature pages' plates. Widths are the design's columns less the plate's 8px on
 * each side, as in `plate-stills.ts`. The stills script reads this list too, so it imports nothing.
 */
const LESSON_STAGE = "[data-slot=lesson-stage]";
const RESULT = "[data-slot=stage-object], [data-slot=stage-title], [data-slot=stage-readouts]";
const CHALLENGE_QUESTION = "[data-slot=checkpoint-question]";
const CERTIFICATE = "[data-slot=certificate-drawing]";

/** Each half of a hero pair (384px), a hero's lone piece and a See also cell: four columns. */
const PAIR = 368;
const CELL = 368;
/** An idea's scene: five columns (486px). */
const SCENE = 470;
/** Every plate on a phone (350px). */
const PHONE = 334;
/** A plate on a tablet: the whole 640px column. */
const TABLET = 624;

/** A plate captured at `width` on a laptop and across the column on a tablet and a phone. */
function plate(
  screen: string,
  width: number,
  crop?: Pick<PlateSpec, "part" | "through">,
): PlateSpec {
  return { laptop: { width }, phone: { width: PHONE }, screen, tablet: { width: TABLET }, ...crop };
}

export const FEATURE_PLATES = {
  askAlsoNotebook: plate("notebook", CELL),
  askAlsoPlan: plate("plan-career-change-2", CELL),
  askAlsoTutor: plate("tutor-why", CELL),
  askDone: plate("lesson-done", PAIR, { part: RESULT }),
  askPlan: plate("plan-learn-anything-1", SCENE),
  askTry: plate("lesson-try", SCENE, { through: LESSON_STAGE }),
  askWorked: plate("lesson-worked", PAIR, { through: LESSON_STAGE }),
  callHeroCall: plate("call", PAIR),
  callHeroFeedback: plate("call-feedback", PAIR),
  callPlan: plate("plan-call", SCENE),
  callSpeakingTask: plate("call-speaking-task", SCENE),
  certificateCourse: plate("certificate-course", PAIR, { part: CERTIFICATE }),
  certificateLanguage: plate("certificate-language", SCENE),
  challengesPlan: plate("plan-trickster", SCENE),
  duelHeroQuestion: plate("duel", PAIR, { through: CHALLENGE_QUESTION }),
  duelHeroWon: plate("duel-won", PAIR, { part: RESULT }),
  mapsAlsoChart: plate("lesson-chart", CELL, { through: LESSON_STAGE }),
  mapsAlsoPlan: plate("plan-material", CELL),
  mapsAlsoReview: plate("review-question", CELL, { through: LESSON_STAGE }),
  mapsLibrary: plate("mind-maps-page", SCENE),
  materialNotes: plate("understood-notes", SCENE),
  materialPlan: plate("plan-material", PAIR),
  materialSyllabus: plate("understood-marketing", SCENE),
  materialUnderstood: plate("understood-biology", PAIR),
  mistakeHeroAnswered: plate("mistake", PAIR, { through: LESSON_STAGE }),
  mistakeHeroNotebook: plate("notebook", PAIR),
  mistakeMockReview: plate("mock-review", SCENE),
  mistakePlan: plate("plan-grow-your-business-2", SCENE),
  mockHeroResult: plate("mock-result", PAIR),
  mockPlan: plate("plan-mock", SCENE),
  mockReview: plate("mock-review", SCENE),
  planCareer: plate("plan-career-change", CELL),
  planExam: plate("plan-exam-0", CELL),
  planLanguage: plate("plan-language-learning", CELL),
  planNotes: plate("understood-notes", SCENE),
  planTestOut: plate("test-out", SCENE),
  remindersHero: plate("reminders", CELL),
  remindersToday: plate("plan-learn-anything-2", SCENE),
  reviewDialogue: plate("lesson-dialogue", SCENE, { through: LESSON_STAGE }),
  reviewHeroPlan: plate("plan-exam-0", PAIR),
  reviewHeroQuestion: plate("review-question", PAIR, { through: LESSON_STAGE }),
  reviewPlan: plate("plan-school-and-college-2", SCENE),
  skipLevel: plate("level-result", PAIR),
  skipPlan: plate("plan-language-learning-1", SCENE),
  skipTestOut: plate("test-out", SCENE),
  tutorAnother: plate("tutor-another", SCENE),
  tutorHeroCustomers: plate("tutor-customers", PAIR),
  tutorHeroLesson: plate("lesson-customers", PAIR, { through: LESSON_STAGE }),
  tutorHeroQuestion: plate("mistake", PAIR, { through: LESSON_STAGE }),
  tutorHeroWhy: plate("tutor-why", PAIR),
  tutorMemory: plate("tutor-memory", SCENE),
  tutorPractice: plate("tutor-practice", SCENE),
  writingArguments: plate("writing-arguments", SCENE),
  writingHeroResult: plate("writing-result", PAIR),
  writingHeroStructure: plate("writing-structure", PAIR),
  writingPlan: plate("plan-essay", SCENE),
} as const satisfies Record<string, PlateSpec>;
