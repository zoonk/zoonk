import { type PlateSpec } from "./plate-stills.ts";

/*
 * The tool and feature pages' plates. Widths are the design's columns less the plate's 8px on
 * each side, as in `plate-stills.ts`. The stills script reads this list too, so it imports nothing.
 */
const LESSON_STAGE = "[data-slot=lesson-stage]";
const RESULT = "[data-slot=stage-object] > *, [data-slot=stage-title], [data-slot=stage-readouts]";
const CHALLENGE_QUESTION = "[data-slot=checkpoint-question]";
const CERTIFICATE = "[data-slot=certificate-drawing]";
const CONVERSATION_HEIGHT = 1280;
export const PRACTICE = "[data-slot=activity-step] > *";
export const WORD_BANK = "[data-slot=word-bank]";
/** A test's result: its title, what it found and the next lesson, without the button at the screen's foot. */
export const TEST_RESULT = "[data-slot=onboarding-column]";

/** Each half of a hero pair (384px), a hero's lone piece and a See also cell: four columns. */
const PAIR = 368;
/** An idea's scene: five columns (486px). */
const SCENE = 470;
/** Every plate on a 393px phone (353px). */
export const PHONE = 337;
/** A plate on a tablet: the whole 640px column. */
const TABLET = 624;
/**
 * The buddy's card on its own: the product draws it at most 520px wide, so on a tablet its plate
 * is the card's width with the screen's margin, never the column's, and leaves no band beside it.
 */
const TUTOR_CARD = 552;

/**
 * The language certificate's whole page, with what the learner can do: the Solutions page shows
 * the same screen's drawing alone at these sizes.
 */
const PAGE = "page";

/** A row's height on a laptop, so the two pieces of a pair and the cells of a row match (408px). */
const ROW = 392;
/** A result whose button sits at the screen's foot ends with its last line, above the button. */
const RESULT_CUT = 240;
/** A plan's Mind maps page ends with its list, above the bottom bar's button. */
const LIBRARY_CUT = 360;
/** A call's intro ends with its situation, above the button at the screen's foot. */
const CALL_CUT = 440;
/** A speaking task's result ends with its criteria, above the button at the screen's foot. */
const CRITERIA_CUT = 320;
/** A screen taller than this on a phone or a tablet ends at its last line above it. */
const TALL = 600;

/**
 * `cut` ends the laptop's capture, `narrow` the tablet's and the phone's, and `end` every size's,
 * such as a result above its button.
 */
type Crop = Pick<PlateSpec, "part" | "pinned" | "through"> & {
  cut?: number;
  end?: number;
  narrow?: number;
};

/** A plate captured at `width` on a laptop and across the column on a tablet and a phone. */
function plate(screen: string, width: number, { cut, end, narrow, ...crop }: Crop = {}): PlateSpec {
  const short = { cut: end ?? narrow };

  return {
    laptop: { cut: end ?? cut, width },
    phone: { ...short, width: PHONE },
    screen,
    tablet: { ...short, width: TABLET },
    ...crop,
  };
}

/** One of a pair's two pieces, or a See also cell: four columns, cut to the row's height. */
function rowPlate(screen: string, crop: Crop = {}): PlateSpec {
  return plate(screen, PAIR, { cut: ROW, ...crop });
}

const notebook = {
  ...plate("notebook", PAIR),
  laptop: { through: "[data-slot=mistakes-inbox] > button", width: PAIR },
};

export const FEATURE_PLATES = {
  askAlsoNotebook: notebook,
  askAlsoPlan: rowPlate("plan-career-change-2"),
  askAlsoTutor: rowPlate("tutor-why"),
  askDone: rowPlate("lesson-done", { part: RESULT }),
  askPlan: plate("plan-learn-anything-1", SCENE),
  askTry: plate("lesson-try", SCENE, { part: PRACTICE }),
  askWorked: rowPlate("lesson-worked", { through: LESSON_STAGE }),
  callHeroCall: rowPlate("call", { narrow: CALL_CUT }),
  callHeroFeedback: rowPlate("call-feedback", { narrow: TALL }),
  callPlan: plate("plan-call", SCENE),
  callSpeakingTask: plate("call-speaking-task", SCENE, { end: CRITERIA_CUT }),
  certificateCourse: plate("certificate-course", PAIR, { part: CERTIFICATE }),
  certificateLanguage: {
    ...plate("certificate-language", SCENE),
    phone: { as: PAGE, width: PHONE },
    tablet: { as: PAGE, width: TABLET },
  },
  challengesPlan: plate("plan-trickster", SCENE),
  duelHeroQuestion: plate("duel", PAIR, { through: CHALLENGE_QUESTION }),
  duelHeroWon: rowPlate("duel-won", { part: RESULT }),
  mapsAlsoChart: plate("lesson-chart", PAIR, { through: LESSON_STAGE }),
  mapsAlsoPlan: rowPlate("plan-material"),
  mapsAlsoReview: rowPlate("review-question", { through: LESSON_STAGE }),
  mapsLibrary: plate("mind-maps-page", SCENE, { end: LIBRARY_CUT }),
  materialNotes: plate("understood-notes", SCENE),
  materialPlan: rowPlate("plan-material"),
  materialSyllabus: plate("understood-marketing", SCENE),
  materialUnderstood: plate("understood-biology", PAIR),
  mistakeHeroAnswered: rowPlate("mistake", { through: LESSON_STAGE }),
  mistakeHeroNotebook: notebook,
  mistakeMockReview: plate("mock-review", SCENE),
  mistakePlan: plate("plan-grow-your-business-2", SCENE),
  mockHeroResult: plate("mock-result", PAIR),
  mockPlan: plate("plan-mock", SCENE),
  mockReview: plate("mock-review", SCENE),
  planCareer: plate("plan-career-change", PAIR),
  planExam: plate("plan-exam-0", PAIR),
  planLanguage: plate("plan-language-learning", PAIR),
  planNotes: plate("understood-notes", SCENE),
  planPath: plate("plan-path", SCENE),
  planTestOut: plate("test-out", SCENE, { end: RESULT_CUT }),
  remindersHero: plate("reminders", PAIR),
  remindersToday: plate("plan-learn-anything-2", SCENE),
  reviewDialogue: plate("lesson-dialogue", SCENE, { pinned: WORD_BANK, through: LESSON_STAGE }),
  reviewHeroPlan: rowPlate("plan-exam-0"),
  reviewHeroQuestion: rowPlate("review-question", { through: LESSON_STAGE }),
  reviewPlan: plate("plan-school-and-college-2", SCENE),
  skipLevel: plate("level-result", PAIR, { through: TEST_RESULT }),
  skipPlan: plate("plan-language-learning-1", SCENE),
  skipTestOut: plate("test-out", SCENE, { end: RESULT_CUT }),
  tutorAnother: plate("tutor-another", SCENE),
  tutorHeroCustomers: plate("tutor-customers", PAIR),
  tutorHeroLesson: plate("lesson-customers", PAIR, { through: LESSON_STAGE }),
  tutorHeroQuestion: rowPlate("mistake", { through: LESSON_STAGE }),
  tutorHeroWhy: plate("tutor-why", PAIR),
  tutorMemory: plate("tutor-memory", SCENE),
  tutorPractice: plate("tutor-practice", SCENE),
  tutorWay: {
    laptop: { height: CONVERSATION_HEIGHT, width: SCENE },
    part: "section[data-status]",
    phone: { height: CONVERSATION_HEIGHT, width: PHONE },
    screen: "tutor-way",
    tablet: { height: CONVERSATION_HEIGHT, width: TUTOR_CARD },
  },
  writingArguments: plate("writing-arguments", SCENE),
  writingHeroResult: plate("writing-result", PAIR, {
    through: "[data-slot=writing-result] > [data-slot=step-card]",
  }),
  writingHeroStructure: plate("writing-structure", PAIR),
  writingPlan: plate("plan-essay", SCENE),
} as const satisfies Record<string, PlateSpec>;
