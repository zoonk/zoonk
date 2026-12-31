/**
 * The product pieces the public site lays on its posters: each is a real product screen captured
 * once at a phone's width, in every language, light and dark, then drawn at any size (`Piece`).
 * The capture script reads this list too, so it imports nothing.
 *
 * `part` keeps only the elements it names, `through` keeps the screen down to that element, and
 * `cut` ends it at its last whole line above that height. `height` is a screen taller than a phone's,
 * for a chat that scrolls on one, or one short enough to bring its bar up. `moving` keeps the
 * screen's motion on, for one whose motion shows what it's doing, such as listening.
 *
 * @lintignore Knip's production run doesn't see the capture script that reads this.
 */
export type ScreenPieceSpec = {
  cut?: number;
  height?: number;
  moving?: boolean;
  part?: string;
  screen: string;
  through?: string;
};

const CERTIFICATE = "[data-slot=certificate-drawing]";
const LESSON_STAGE = "[data-slot=lesson-stage]";
/** A result (a lesson finished, a fight won): its picture, title and numbers, without the bar. */
const RESULT = "[data-slot=stage-object] > *, [data-slot=stage-title], [data-slot=stage-readouts]";
/** A result or a list whose button sits at the screen's foot ends with its last line above it. */
const ABOVE_BUTTON = 640;

/** A lesson told on a drawing, on a phone short enough to keep what came out near it. */
const drawn = (screen: string) => ({ height: 704, screen });
const stage = (screen: string) => ({ screen, through: LESSON_STAGE });
/** Learn's road and its next lesson down to its line, the height its scenes are laid out for. */
const plan = (screen: string) => ({ screen, through: "[data-slot=cover-line] > *" });
/** Learn under the road: its stage's few lessons, the next one first. */
const stageLessons = (screen: string) => ({
  part: "[data-slot=stage-heading], [data-slot=stage-lessons]",
  screen,
});

/**
 * Screens from the studio's demo pages (`/demo/<screen>`).
 * @lintignore
 */
export const SCREEN_PIECES = {
  callFeedback: { cut: ABOVE_BUTTON, screen: "call-feedback" },
  callIntro: { cut: ABOVE_BUTTON, screen: "call" },
  callTask: { cut: ABOVE_BUTTON, screen: "call-speaking-task" },
  certificateCourse: { part: CERTIFICATE, screen: "certificate-course" },
  certificateLanguage: { part: CERTIFICATE, screen: "certificate-language" },
  certificatePhysics: { part: CERTIFICATE, screen: "certificate-physics" },
  duel: { screen: "duel", through: "[data-slot=checkpoint-question]" },
  duelWon: { part: RESULT, screen: "duel-won" },
  lessonAverage: drawn("lesson-average"),
  lessonAverageQuestion: stage("lesson-average-question"),
  lessonAverageTry: { height: 560, screen: "lesson-average-try" },
  lessonChart: stage("lesson-chart"),
  lessonCustomers: stage("lesson-customers"),
  lessonDialogue: stage("lesson-dialogue"),
  lessonGuitar: { height: 640, moving: true, screen: "lesson-guitar" },
  lessonGuitarHold: stage("lesson-guitar-hold"),
  lessonLight: stage("lesson-light"),
  lessonMistake: stage("mistake"),
  lessonReview: stage("review-question"),
  lessonSketch: stage("lesson-sketch"),
  lessonSpeech: { screen: "lesson-speech", through: "[data-slot=interactive-step-layout]" },
  lessonSql: stage("lesson-sql"),
  lessonStory: { height: 670, screen: "lesson-story" },
  lessonTry: stage("lesson-try"),
  lessonWaves: drawn("lesson-waves"),
  lessonWordOfMouth: drawn("lesson-word-of-mouth"),
  lessonWorked: stage("lesson-worked"),
  level: { cut: ABOVE_BUTTON, screen: "level-result" },
  mapLibrary: { cut: ABOVE_BUTTON, screen: "mind-maps-page" },
  memory: { screen: "tutor-memory", through: "[data-slot=page-section]" },
  mockResult: { screen: "mock-result" },
  mockReview: { screen: "mock-review" },
  notebook: { screen: "notebook", through: "[data-slot=mistake-entry]" },
  personCode: { screen: "person-code" },
  personInterests: { screen: "person-interests" },
  personJob: { screen: "person-job" },
  personPage: { screen: "person-page", through: "[data-slot=timeline-role]:nth-child(2)" },
  personProjects: { screen: "person-projects" },
  personSkill: { screen: "person-skill" },
  personSkills: { screen: "person-skills" },
  personSwitches: { cut: 545, screen: "person-switches" },
  personTested: { cut: 270, screen: "person-skills" },
  planBusiness: plan("plan-grow-your-business"),
  planCall: plan("plan-call"),
  planCareer: plan("plan-career-change"),
  planEssay: plan("plan-essay"),
  planExam: plan("plan-exam-0"),
  planLanguage: plan("plan-language-learning"),
  planMaterial: plan("plan-material"),
  planMistakes: {
    part: "[data-slot=stage-lessons], [data-slot=home-list]",
    screen: "plan-mistakes",
  },
  planMock: plan("plan-mock"),
  planPath: { screen: "plan-path" },
  planReview: plan("plan-review"),
  reminders: { screen: "reminders" },
  stageBusiness: stageLessons("plan-grow-your-business"),
  stageCosts: stageLessons("plan-costs"),
  stagePhysics: stageLessons("plan-learn-anything"),
  stageSchool: stageLessons("plan-school-and-college"),
  testOut: { cut: ABOVE_BUTTON, screen: "test-out" },
  tutorAnother: { screen: "tutor-another" },
  tutorCustomers: { screen: "tutor-customers" },
  tutorLight: { screen: "tutor-light" },
  tutorPractice: { screen: "tutor-practice" },
  tutorSchool: { screen: "tutor-school" },
  tutorWay: { height: 960, screen: "tutor-way" },
  understoodBiology: { screen: "understood-biology" },
  understoodMarketing: { screen: "understood-marketing" },
  understoodNotes: { screen: "understood-notes" },
  understoodSchool: { screen: "understood-school" },
  writingResult: {
    screen: "writing-result",
    through: "[data-slot=writing-result] > [data-slot=step-card]",
  },
  writingStructure: { screen: "writing-structure" },
  writingTarget: { screen: "writing-target" },
} as const satisfies Record<string, ScreenPieceSpec>;

/**
 * Lessons, calls and tests mid-answer, from the stores' scenes (`/demo/store#<scene>`).
 * @lintignore
 */
export const SCENE_PIECES = {
  call: "call",
  earth: "earth",
  mock: "mock",
  piano: "lesson",
  ready: "ready.languagePlan",
  tutorMolecule: "tutor",
} as const satisfies Record<string, string>;

/**
 * Lesson tools with no words in them, the same picture in every language.
 * @lintignore
 */
export const TOOL_PIECES = {
  curve: "curve",
  keys: "keys",
  notation: "notationPlayer",
} as const satisfies Record<string, string>;

/**
 * Real lessons' drawings without their words (`/demo/drawing-<name>`), the same in every language.
 * @lintignore
 */
export const DRAWING_PIECES = {
  drawingAverage: "average",
  drawingBread: "bread",
  drawingDrain: "drain",
  drawingLock: "lock",
  drawingMolecule: "molecule",
  drawingOffside: "offside",
  drawingPerspective: "perspective",
  drawingTimeZones: "timeZones",
  drawingVaccine: "vaccine",
  drawingWaves: "waves",
} as const satisfies Record<string, string>;

type DrawingPieceName = keyof typeof DRAWING_PIECES;
type ScreenPieceName = keyof typeof SCREEN_PIECES;
type ScenePieceName = keyof typeof SCENE_PIECES;
type ToolPieceName = keyof typeof TOOL_PIECES;
export type PieceName = DrawingPieceName | ScreenPieceName | ScenePieceName | ToolPieceName;
