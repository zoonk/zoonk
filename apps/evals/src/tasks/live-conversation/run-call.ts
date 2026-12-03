import { checkConversationObjectives } from "@zoonk/ai/tasks/language/conversation-objectives";
import {
  type LiveConversationInstructionsParams,
  buildLiveConversationInstructions,
  getLiveConversationLanguageName,
  hasLiveCallVariety,
} from "@zoonk/ai/tasks/language/live-conversation-instructions";
import {
  buildLiveCallScript,
  getObjectivesProgressCue,
} from "@zoonk/core/language/conversations/_utils/live-call-script";
import { type LanguageConversationSetup } from "@zoonk/core/language/conversations/conversation-contract";
import { openGeminiLiveCall } from "./gemini-live-call";
import {
  type CallTurn,
  type SimulatedLearner,
  buildLearnerPrompt,
  writeLearnerLine,
} from "./learner";
import { type LiveCall, type LiveCallCue, openLiveCall } from "./live-call";

type RolePlayCall = Omit<
  Extract<LiveConversationInstructionsParams, { kind: "unit" }>,
  "continuesCall"
>;

export type LiveConversationInput = { call: RolePlayCall; learner: SimulatedLearner };

type LiveCallRun = LiveConversationInput & { model: string };

type CallProgress = {
  met: string[];
  turns: CallTurn[];
  allMet: boolean;
  saidGoodbye: boolean;
  /** Milliseconds from each cue to the first transcript of the character's reply. */
  latencies: (number | null)[];
};

type CallContext = {
  call: RolePlayCall;
  cues: LanguageConversationSetup["script"]["cues"];
  learner: SimulatedLearner;
  learnerPrompt: string;
  live: LiveCall;
};

/** The app holds its goodbye until the learner had a chance to answer the character's last words. */
const CLOSING_STEP =
  "Answer what they just said or asked, in a few words. If they asked nothing, just say thanks.";

/** The app's typed-reply cue: its text, then the reply quoted so it reads as data. */
function toTypedReplyCue(cue: LiveCallCue, reply: string): LiveCallCue {
  return { channel: cue.channel, text: `${cue.text}${JSON.stringify(reply)}` };
}

function characterTurn(text: string): CallTurn {
  return { objectivesMet: [], speaker: "character", text };
}

/** What the character said after falling quiet and before the next cue went out. */
function addUnprompted(turns: CallTurn[], before: string): CallTurn[] {
  return before ? [...turns, { ...characterTurn(before), unprompted: true }] : turns;
}

async function say({
  context: { cues, live },
  line,
  note,
  progress,
}: {
  context: CallContext;
  line: string;
  note?: LiveCallCue;
  progress: CallProgress;
}): Promise<CallProgress> {
  const { before, firstTextMs, reply } = await live.exchange(
    toTypedReplyCue(cues.typedReply, line),
    note,
  );

  return {
    ...progress,
    latencies: [...progress.latencies, firstTextMs],
    turns: [
      ...addUnprompted(progress.turns, before),
      { objectivesMet: [], speaker: "learner", text: line },
      characterTurn(reply),
    ],
  };
}

/**
 * The production check the app runs once the character has answered, on the objectives still
 * open; the learner's line before that answer gets the marks.
 */
async function checkObjectives({
  call,
  progress,
}: {
  call: RolePlayCall;
  progress: CallProgress;
}): Promise<CallProgress> {
  const open = call.scenario.objectives.filter(
    (objective) => !progress.met.includes(objective.label),
  );

  const { data } = await checkConversationObjectives({
    characterNotes: call.scenario.characterBrief,
    learnerLanguage: call.learnerLanguage,
    objectives: open,
    situation: call.scenario.situation,
    targetLanguage: call.targetLanguage,
    turns: progress.turns.map(({ speaker, text }) => ({ speaker, text })),
  });

  const marked = [...new Set(data.met.map((objective) => objective.label))];
  const met = [...progress.met, ...marked];
  const learnerIndex = progress.turns.findLastIndex((turn) => turn.speaker === "learner");

  return {
    ...progress,
    allMet: open.every((objective) => met.includes(objective.label)),
    met,
    saidGoodbye: data.goodbye,
    turns: progress.turns.map((turn, index) =>
      index === learnerIndex ? { ...turn, objectivesMet: marked } : turn,
    ),
  };
}

/**
 * One learner line per step: the check of the last answer runs while the learner writes, as it runs
 * while they speak in the app, and its progress cue goes out with their line. Once every objective
 * is met or the plan has run out, the learner's line is followed by the app's goodbye cue.
 */
async function playStep({
  context,
  progress,
  step,
}: {
  context: CallContext;
  progress: CallProgress;
  step: number;
}): Promise<CallProgress> {
  const { call, cues, learner, learnerPrompt, live } = context;
  const instruction = learner.plan[step] ?? CLOSING_STEP;

  const [checked, line] = await Promise.all([
    step === 0 ? null : checkObjectives({ call, progress }),
    writeLearnerLine({ step: instruction, systemPrompt: learnerPrompt, turns: progress.turns }),
  ]);

  const heard = checked ?? progress;

  if (heard.saidGoodbye) {
    return heard;
  }

  const labels = call.scenario.objectives.map((objective) => objective.label);
  const open = labels.filter((label) => !heard.met.includes(label));

  const note =
    heard.met.length > progress.met.length
      ? getObjectivesProgressCue({ met: heard.met, open })
      : undefined;

  const answered = await say({ context, line, note, progress: heard });

  if (!heard.allMet && step < learner.plan.length) {
    return playStep({ context, progress: answered, step: step + 1 });
  }

  const { before, firstTextMs, reply } = await live.exchange(
    heard.allMet ? cues.goodbyeDone : cues.goodbye,
  );

  return {
    ...answered,
    latencies: [...answered.latencies, firstTextMs],
    turns: [...addUnprompted(answered.turns, before), characterTurn(reply)],
  };
}

/**
 * A practice call as the app runs it, with the production instructions, cues and objective check.
 * A cheap text model plays the learner from the case's plan, typing each line once the character
 * falls quiet, and answers what the character says.
 */
export async function runLiveCall({ call, learner, model }: LiveCallRun) {
  const instructions = buildLiveConversationInstructions({ ...call, continuesCall: false });

  const script = buildLiveCallScript({
    character: call.scenario.character,
    continuesCall: false,
    examiner: false,
    language: getLiveConversationLanguageName(call),
    openingLine: call.scenario.openingLine,
    variety: hasLiveCallVariety(call),
  });

  const learnerPrompt = buildLearnerPrompt({
    learner,
    learnerLanguage: call.learnerLanguage,
    level: call.level,
    targetLanguage: call.targetLanguage,
  });

  const open = model.startsWith("google/") ? openGeminiLiveCall : openLiveCall;

  const live = await open({
    instructions,
    modelId: model,
    script,
    targetLanguage: call.targetLanguage,
    targetRegion: call.targetRegion,
  });

  const context = { call, cues: script.cues, learner, learnerPrompt, live };

  try {
    const first = await live.exchange(script.cues.opening);
    const opening = first.reply ? first : await live.exchange(script.cues.opening);

    const ended = await playStep({
      context,
      progress: {
        allMet: false,
        // When the first cue goes unanswered, the learner waits through the retry too.
        latencies: [
          opening.firstTextMs === null ? null : opening.sentAt + opening.firstTextMs - first.sentAt,
        ],
        met: [],
        saidGoodbye: false,
        turns: [characterTurn(opening.reply)],
      },
      step: 0,
    });

    const usage = await live.close();

    return { instructions, latencies: ended.latencies, learnerPrompt, turns: ended.turns, usage };
  } catch (error) {
    await live.close();
    throw error;
  }
}
