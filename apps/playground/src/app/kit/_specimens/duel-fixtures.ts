import { type CheckpointProvider } from "@zoonk/learn/checkpoints/checkpoint-context";
import { type CheckpointScreen } from "@zoonk/learn/checkpoints/checkpoint-screen";

type ScreenProps = React.ComponentProps<typeof CheckpointScreen>;
export type DuelCheckpoint = ScreenProps["checkpoint"];
export type DuelActions = ScreenProps["actions"];
export type DuelCompletion = NonNullable<Awaited<ReturnType<DuelActions["finish"]>>>;
export type DuelState = React.ComponentProps<typeof CheckpointProvider>["value"]["duel"]["state"];
type Question = DuelCheckpoint["questions"][number];

export type FightSize = "phase" | "weekly";

/** Every question's right answer is its second option, so a specimen can be played to either end. */
export const RIGHT_OPTION = 1;

const SIZES = {
  phase: { brainPower: 200, passMark: 7, questions: 10 },
  weekly: { brainPower: 300, passMark: 4, questions: 5 },
} as const;

const OWN_BRAIN_POWER = 12;

const ASKED: readonly { options: string[]; question: string }[] = [
  {
    options: [
      "The state with the electron at rest",
      "The lowest energy the atom can have",
      "The state closest to the nucleus",
      "Any state that lasts a long time",
    ],
    question: "An atom's ground state is…",
  },
  {
    options: [
      "It moves too fast to fall",
      "Its energy can't go below the ground state",
      "The nucleus pushes it away",
      "It has no charge",
    ],
    question: "Why doesn't the electron fall into the nucleus?",
  },
  {
    options: ["A wider box", "A narrower box", "A colder box", "A heavier nucleus"],
    question: "Which change makes a confined electron move faster?",
  },
  {
    options: ["Its exact path", "Where it's likely to be found", "Its charge", "Its mass"],
    question: "What does an electron's cloud show?",
  },
  {
    options: ["It speeds up", "It emits a photon", "It splits in two", "It gains charge"],
    question: "What happens when an electron drops to a lower level?",
  },
  {
    options: ["Any amount", "Only certain amounts", "None at all", "Only its rest energy"],
    question: "How much energy can a bound electron have?",
  },
  {
    options: ["Its speed", "Its wavelength", "Its brightness", "Its direction"],
    question: "Which property of a photon sets its color?",
  },
  {
    options: ["Three", "Two", "One", "Any number"],
    question: "How many electrons fit in one orbital?",
  },
  {
    options: ["Its mass", "Its position and momentum", "Its charge", "Its spin alone"],
    question: "Which pair can't both be known exactly?",
  },
  {
    options: ["It stays put", "It can pass through", "It always bounces back", "It vanishes"],
    question: "What can an electron do at a thin barrier?",
  },
];

function question(index: number, answered: boolean | undefined): Question {
  const asked = ASKED[index % ASKED.length];

  return {
    answered: answered === undefined ? null : { blank: false, isCorrect: answered },
    capsuleKey: null,
    citation: null,
    context: null,
    drill: null,
    entry: null,
    format: "multipleChoice",
    image: null,
    itemId: `question-${index}`,
    key: null,
    left: null,
    mistakeId: null,
    options: asked?.options ?? [],
    placement: false,
    question: asked?.question ?? "",
    quoted: false,
    right: null,
    select: 1,
    set: null,
    skillId: "skill",
    unit: null,
    visual: null,
  };
}

/** `answered` are the verdicts of the questions already answered, in order. */
export function duelCheckpoint({
  answered = [],
  result = null,
  retry = null,
  size,
}: {
  answered?: readonly boolean[];
  result?: DuelCheckpoint["result"];
  retry?: DuelCheckpoint["retry"];
  size: FightSize;
}): DuelCheckpoint {
  const fight = SIZES[size];

  return {
    blockId: "block",
    checklist: [],
    kind: size === "weekly" ? "weekly" : "boss",
    mock: false,
    nextPhase: null,
    passMark: fight.passMark,
    phase: null,
    planItemId: "plan-item",
    questions: Array.from({ length: fight.questions }, (_, index) =>
      question(index, answered[index]),
    ),
    reinforcementLessons: 0,
    rematch: false,
    result,
    retry,
    reward: { badge: true, brainPower: fight.brainPower, glasses: null, phaseComplete: false },
    sessionId: "session",
    status: result ? "completed" : "active",
    timeLimitMinutes: null,
    title: null,
    trueFalseLabels: "trueFalse",
    ...(size === "weekly" && { weeklyActivity: "trickster" as const }),
  };
}

/** A duel in the middle of an answer's beat: the last verdict is the one on screen. */
export function duelState(verdicts: readonly boolean[]): DuelState {
  const last = verdicts.length - 1;
  const isCorrect = verdicts[last] ?? false;

  return {
    completion: null,
    confirmed: null,
    error: null,
    failures: 0,
    feedback: {
      answer: { selectedIndex: isCorrect ? RIGHT_OPTION : 0 },
      isCorrect,
      itemId: `question-${last}`,
    },
    pending: false,
    phase: "duel",
    reinforcementLessons: 0,
    selected: null,
    streak: last - verdicts.lastIndexOf(false),
    transcripts: {},
    verdicts: Object.fromEntries(verdicts.map((verdict, index) => [`question-${index}`, verdict])),
  };
}

export function duelCompletion({
  checkpoint,
  verdicts,
}: {
  checkpoint: DuelCheckpoint;
  verdicts: readonly boolean[];
}): DuelCompletion {
  const correct = verdicts.filter(Boolean).length;
  const passed = correct >= checkpoint.passMark;

  return {
    blockId: checkpoint.blockId,
    blocks: [],
    brainPower: passed ? checkpoint.reward.brainPower : OWN_BRAIN_POWER,
    capsulesOpened: 0,
    ceremony: null,
    certificates: [],
    checkpoint: {
      answers: verdicts.map((isCorrect, index) => ({
        correctAnswer: { selectedIndex: RIGHT_OPTION },
        explanation: null,
        isCorrect,
        itemId: `question-${index}`,
        workedSteps: [],
      })),
      correct,
      kind: checkpoint.kind,
      passMark: checkpoint.passMark,
      passed,
      total: verdicts.length,
      weeklyActivity: checkpoint.weeklyActivity,
    },
    completedMissions: [],
    correct,
    dayProgress: { catchUp: null, lead: "done", lessonsComing: false, percent: 50 },
    deferredLessonsCount: 0,
    finishedChapter: null,
    finishedChapterId: null,
    fullMeal: { bonus: 0, paid: false },
    goalId: null,
    milestones: [],
    minutes: { dailyGoal: 20, done: 10, left: 10, planned: 20 },
    missions: [],
    netScore: null,
    next: null,
    nextBlockId: null,
    reached: { energy: null, level: null },
    reminderOffer: null,
    sessionBar: { completed: 2, total: 4 },
    sessionCompleted: false,
    sessionId: checkpoint.sessionId,
    testOutOffer: null,
    topHyperdrive: 0,
    total: verdicts.length,
  };
}
