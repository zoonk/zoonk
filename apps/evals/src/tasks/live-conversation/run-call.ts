import { checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import {
  type LiveConversationInstructionsParams,
  buildLiveConversationInstructions,
  getLiveConversationLanguageName,
  hasLiveCallVariety,
} from "@zoonk/ai/tasks/language/live-conversation-instructions";
import { findFinishedMockParts } from "@zoonk/core/language/conversations/_utils/finished-mock-parts";
import { buildLiveCallScript } from "@zoonk/core/language/conversations/_utils/live-call-script";
import { type LanguageConversationSetup } from "@zoonk/core/language/conversations/conversation-contract";
import { openGatewayRealtimeCall, runsOnGatewayRealtime } from "./gateway-realtime-call";
import { openGeminiLiveCall } from "./gemini-live-call";
import {
  type CallTurn,
  type SimulatedLearner,
  buildLearnerPrompt,
  writeLearnerLine,
} from "./learner";
import { type LiveCall, type LiveCallCue, openLiveCall } from "./live-call";

type CallOf<TKind> = Omit<
  Extract<LiveConversationInstructionsParams, { kind: TKind }>,
  "continuesCall"
>;

export type LiveConversationInput = {
  call: CallOf<"speakingMock"> | CallOf<"unit">;
  learner: SimulatedLearner;
};

type LiveCallRun = LiveConversationInput & { model: string };

type CallProgress = {
  turns: CallTurn[];
  /** Milliseconds from each cue to the first transcript of the character's reply. */
  latencies: (number | null)[];
};

type CallContext = {
  call: LiveConversationInput["call"];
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
  return `${cue}${JSON.stringify(reply)}`;
}

function characterTurn(text: string): CallTurn {
  return { speaker: "character", text };
}

/** What the character said after falling quiet and before the next cue went out. */
function addUnprompted(turns: CallTurn[], before: string): CallTurn[] {
  return before ? [...turns, { ...characterTurn(before), unprompted: true }] : turns;
}

/** A mutual goodbye ends any call, and an examiner's closing ends a mock. */
async function isOver({ call }: CallContext, turns: CallTurn[]): Promise<boolean> {
  if (call.kind === "speakingMock") {
    const parts = call.parts.map(({ label, lines }) => ({ label, lines: [...lines] }));

    if (findFinishedMockParts({ ended: false, parts, turns }).closed) {
      return true;
    }
  }

  const { data } = await checkCallGoodbye({ turns });
  return data.goodbye;
}

async function say({
  context: { cues, live },
  line,
  progress,
}: {
  context: CallContext;
  line: string;
  progress: CallProgress;
}): Promise<CallProgress> {
  const { before, firstTextMs, reply } = await live.exchange(
    toTypedReplyCue(cues.typedReply, line),
  );

  return {
    ...progress,
    latencies: [...progress.latencies, firstTextMs],
    turns: [
      ...addUnprompted(progress.turns, before),
      { speaker: "learner", text: line },
      characterTurn(reply),
    ],
  };
}

async function playStep({
  context,
  progress,
  step,
}: {
  context: CallContext;
  progress: CallProgress;
  step: number;
}): Promise<CallProgress> {
  const { cues, learner, learnerPrompt, live } = context;
  const instruction = learner.plan[step] ?? CLOSING_STEP;

  const [over, line] = await Promise.all([
    step > 0 && isOver(context, progress.turns),
    writeLearnerLine({ step: instruction, systemPrompt: learnerPrompt, turns: progress.turns }),
  ]);

  if (over) {
    return progress;
  }

  const answered = await say({ context, line, progress });

  if (step < learner.plan.length) {
    return playStep({ context, progress: answered, step: step + 1 });
  }

  const { before, firstTextMs, reply } = await live.exchange(cues.goodbye);

  return {
    ...answered,
    latencies: [...answered.latencies, firstTextMs],
    turns: [...addUnprompted(answered.turns, before), characterTurn(reply)],
  };
}

function pickCallOpener(model: string) {
  if (runsOnGatewayRealtime(model)) {
    return openGatewayRealtimeCall;
  }

  return model.startsWith("google/") ? openGeminiLiveCall : openLiveCall;
}

/**
 * A practice call as the app runs it, with the production instructions, cues and goodbye check.
 * A cheap text model plays the learner from the case's plan, typing each line once the character
 * falls quiet, and answers what the character says.
 */
export async function runLiveCall({ call, learner, model }: LiveCallRun) {
  const instructions = buildLiveConversationInstructions({ ...call, continuesCall: false });

  const script = buildLiveCallScript({
    character: call.scenario.character,
    continuesCall: false,
    examiner: call.kind === "speakingMock",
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

  const live = await pickCallOpener(model)({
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
        // When the first cue goes unanswered, the learner waits through the retry too.
        latencies: [
          opening.firstTextMs === null ? null : opening.sentAt + opening.firstTextMs - first.sentAt,
        ],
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
