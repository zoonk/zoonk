import { assertLocalSpend, countLocalSpend } from "@zoonk/ai/local-spend/local-gateway";
import { computeCallCostUsd } from "@zoonk/ai/pricing/call-cost";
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

/** The character's answer to the learner's last words is its goodbye. */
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
  last,
  line,
  progress,
}: {
  context: CallContext;
  last: boolean;
  line: string;
  progress: CallProgress;
}): Promise<CallProgress> {
  const typed = toTypedReplyCue(cues.typedReply, line);

  const { before, firstTextMs, reply } = await live.exchange(
    last ? `${cues.lastReply}\n\n${typed}` : typed,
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
  const { learner, learnerPrompt } = context;
  const instruction = learner.plan[step] ?? CLOSING_STEP;

  const [over, line] = await Promise.all([
    step > 0 && isOver(context, progress.turns),
    writeLearnerLine({ step: instruction, systemPrompt: learnerPrompt, turns: progress.turns }),
  ]);

  if (over) {
    return progress;
  }

  const last = step === learner.plan.length;
  const answered = await say({ context, last, line, progress });
  return last ? answered : playStep({ context, progress: answered, step: step + 1 });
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
  await assertLocalSpend();

  const instructions = buildLiveConversationInstructions({ ...call, continuesCall: false });

  const script = buildLiveCallScript({
    character: call.scenario.character,
    continuesCall: false,
    exam: call.kind === "speakingMock",
    examiner: call.kind === "speakingMock",
    language: getLiveConversationLanguageName(call),
    minutes: 2,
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

  const hangUp = async () => {
    const { seconds, ...tokens } = await live.close();
    const usage = { audioSeconds: seconds, ...tokens };
    countLocalSpend({ model, usd: computeCallCostUsd({ model, usage }) });
    return usage;
  };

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

    const usage = await hangUp();

    return { instructions, latencies: ended.latencies, learnerPrompt, turns: ended.turns, usage };
  } catch (error) {
    await hangUp();
    throw error;
  }
}
