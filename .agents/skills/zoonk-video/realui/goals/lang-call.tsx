import { PRACTICE_CONVERSATION_MINUTES } from "@repo/packages/core/src/language/conversations/conversation-contract.ts";
import {
  getConversationBrainPower,
  getConversationStars,
  hasPassedConversation,
} from "@repo/packages/core/src/language/conversations/conversation-rules.ts";
import { SPEAKING_MOCK_MINUTES } from "@repo/packages/core/src/language/conversations/speaking-mock-format.ts";
import { ConversationLive } from "@repo/packages/learn/src/language/conversation/conversation-live.tsx";
// The practice call (/conversation/[id]) mid-call and after it, plus the IELTS speaking mock result.
import { ConversationScreen } from "@repo/packages/learn/src/language/conversation/conversation-screen.tsx";
import { type ComponentProps, useEffect } from "react";
import { actions } from "../learn/common";
import { story, type Lang } from "../story";
import { LangLearn as Learn } from "./lang-frame";
import { NOOP } from "./shell";

type ScreenProps = ComponentProps<typeof ConversationScreen>;
type LiveProps = ComponentProps<typeof ConversationLive>;
type Conversation = ScreenProps["conversation"];

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Call details story.ts doesn't hold: objective labels, the learner's line the fix quotes, the second word's respelling. */
const CALL_EXTRA = {
  en: {
    objectives: [
      ["Decir cuánto tiempo te quedas", "Say how long you'll stay."],
      ["Preguntar qué incluye la renta", "Ask what the rent includes."],
      ["Preguntar por el depósito", "Ask about the deposit."],
    ],
    met: 0,
    metAfter: [0, 2],
    said: "Seis meses.",
    better: "Me voy a quedar seis meses.",
    respellings: {
      depósito: [
        "deh-POH-see-toh",
        "Stress the second syllable: deh-POH-see-toh, not DEH-po-see-toh.",
      ],
    },
  },
  pt: {
    objectives: [
      ["Say why you're here", "Diga o motivo da viagem."],
      ["Say where you'll stay", "Diga onde vai ficar."],
      ["Say how long you'll stay", "Diga quanto tempo vai ficar."],
    ],
    met: 0,
    metAfter: [0, 1],
    said: "I stay with a friend.",
    better: "I'll be staying with a friend.",
    respellings: {
      purpose: [
        "PÂR-pâs",
        "O r vem logo depois da vogal e quase não aparece: PÂR-pâs, não pur-PÓ-zi.",
      ],
    },
  },
} as const;

function callParts(lang: Lang) {
  const language = story[lang].language;
  const call = language.call;
  const extra = CALL_EXTRA[lang];
  const [role = "", place = ""] = String(call.role).split(" · ");
  return { call, extra, language, objectives: extra.objectives, place, role };
}

function conversationView(lang: Lang, met: readonly number[]): Conversation {
  const { call, language, objectives, place, role } = callParts(lang);

  return {
    challenge: null,
    character: { name: call.character, place, role },
    exam: null,
    examTask: null,
    goalId: id(1),
    runningMockId: null,
    hints: [],
    id: id(4),
    kind: "practice",
    level: "A2",
    locked: false,
    minutes: PRACTICE_CONVERSATION_MINUTES.at(-1)!,
    objectives: objectives.map(([label, description], index) => ({
      description,
      label,
      met: met.includes(index),
    })),
    openingLine: call.lines[0][1],
    result: null,
    situation: "",
    status: "ready",
    targetLanguage: language.target,
    title: language.units[0][0],
    unit: { chapterId: id(3), title: language.units[0][0] },
  };
}

const HREFS = { exit: "/today", next: "/today" };
const ACTIONS = actions<ScreenProps["actions"]>({});

export function CallLive({ lang }: { lang: Lang }) {
  const { call, extra, objectives } = callParts(lang);
  const conversation = conversationView(lang, []);

  const turns = call.lines.map(([who, text]) => ({
    speaker: who === "me" ? ("learner" as const) : ("character" as const),
    text,
  }));
  const metLabels = [objectives[extra.met]?.[0] ?? ""];
  const live: LiveProps["call"] = {
    end: NOOP,
    continuing: false,
    elapsedSeconds: 74,
    error: null,
    finish: async () => null,
    getCallSoFar: () => ({
      connectionId: null,
      examCuesSent: 0,
      metLabels,
      spokenMs: 74_000,
      turns: turns.map((turn) => ({ ...turn, endMs: null, startMs: null })),
      usedHelp: false,
    }),
    leave: NOOP,
    limit: null,
    markHelpUsed: NOOP,
    metLabels,
    micBlocked: false,
    microphoneProblem: null,
    muted: false,
    onTyping: NOOP,
    phase: "live",
    reconnecting: false,
    sendText: NOOP,
    settle: async () => null,
    start: async () => {},
    toggleMute: NOOP,
    turn: {
      characterSpeaking: false,
      greeted: true,
      learnerSpeaking: false,
      quietHint: false,
      reason: null,
      saidGoodbye: false,
      spokeOutLoud: true,
    },
    turns,
    usedHelp: false,
  };

  return (
    <Learn>
      <ConversationLive call={live} conversation={conversation} grading={false} onEnd={NOOP} />
    </Learn>
  );
}

/** Taps the Steps' Continue `steps` times, so a later step can be captured. */
export function useAdvance(steps: number) {
  useEffect(() => {
    let left = steps;
    let timer: ReturnType<typeof setTimeout>;

    const tap = () => {
      if (left <= 0) return;
      const button = document.querySelector<HTMLButtonElement>(
        'button[aria-keyshortcuts="Enter"]:not([disabled])',
      );
      if (button) {
        button.click();
        left -= 1;
      }
      timer = setTimeout(tap, 150);
    };

    timer = setTimeout(tap, 150);
    return () => clearTimeout(timer);
  }, [steps]);
}

const FEEDBACK_STEPS = ["stars", "well", "improve"];

function callScore(objectives: number, objectivesMet: number) {
  return {
    brainPower: getConversationBrainPower({ checkpoint: null, objectivesMet }),
    passed: hasPassedConversation({ objectives, objectivesMet }),
    stars: getConversationStars({ objectives, objectivesMet, usedHelp: false }),
  };
}

export function CallFeedback({ lang, state }: { lang: Lang; state: string }) {
  const { call, extra, language, objectives } = callParts(lang);
  useAdvance(Math.max(0, FEEDBACK_STEPS.indexOf(state)));

  const respellings: Record<string, readonly [string, string]> = { ...extra.respellings };
  respellings[language.word.word] = [language.word.respelling, language.word.tip];

  const pronunciation = call.words.map((word) => {
    const known =
      respellings[word] ??
      (word.startsWith(language.word.word)
        ? [`${language.word.respelling}-in`, language.word.tip]
        : null);
    return { respelling: known?.[0] ?? "", tip: known?.[1] ?? "", word };
  });

  const conversation: Conversation = {
    ...conversationView(lang, extra.metAfter),
    result: {
      ...callScore(objectives.length, extra.metAfter.length),
      feedback: {
        encouragement: call.wentWell,
        improve: { better: extra.better, said: extra.said, why: call.improve },
        kind: "call",
        missedGoals: [],
        pronunciation,
        wentWell: call.lines.filter(([who]) => who === "me").map(([, text]) => text),
      },
      spokenSeconds: 160,
    },
    status: "completed",
  };

  return (
    <Learn>
      <ConversationScreen
        actions={ACTIONS}
        ask={() => null}
        buddy={null}
        conversation={conversation}
        hrefs={HREFS}
        openMock={() => {}}
      />
    </Learn>
  );
}

const SPEAKING_STEPS = ["band", "criteria", "focus"];

/** Story's band range ("6.5–7.0"), with criteria around it (fluency the focus). */
export function SpeakingResult({ lang, state }: { lang: Lang; state: string }) {
  useAdvance(Math.max(0, SPEAKING_STEPS.indexOf(state)));
  // The IELTS mock belongs to the English story's exam; both languages show its band.
  const { speaking } = story.en.exam;
  const [low = 0, high = low] = speaking.band.split(/[–-]/).map(Number);
  const notes =
    lang === "pt"
      ? [
          [
            "Você fez uma pausa longa antes de dar um exemplo.",
            "Comece pelo exemplo e depois explique o motivo.",
          ],
          [
            "Você repetiu a mesma palavra ao descrever o bairro.",
            "Descreva uma rua ou um prédio específico.",
          ],
          [
            "Você mudou para o presente ao contar como foi a mudança.",
            "Mantenha os verbos no passado ao contar o que aconteceu.",
          ],
          ["Você destacou bem os nomes dos lugares.", "Faça uma pausa curta entre os nomes."],
        ]
      : [
          [
            "You paused for a long time before giving an example.",
            "Start with the example and then explain why it matters.",
          ],
          [
            "You repeated the same word to describe the neighborhood.",
            "Describe a specific street or building.",
          ],
          [
            "You switched to the present tense when describing the move.",
            "Keep the verbs in the past as you tell the story.",
          ],
          ["You stressed the place names clearly.", "Pause briefly between names."],
        ];

  const criteria = [
    ["fluencyCoherence", low, low],
    ["lexicalResource", low, high],
    ["grammar", low, low],
    ["pronunciation", high, high],
  ] as const;
  const scored = criteria.map(([criterion, bandLow, bandHigh], index) => ({
    bandHigh,
    bandLow,
    criterion,
    evidence: notes[index]![0]!,
    tip: notes[index]![1]!,
  }));

  const conversation: Conversation = {
    ...conversationView(lang, []),
    exam: "ielts",
    kind: "speakingMock",
    minutes: SPEAKING_MOCK_MINUTES,
    objectives: [],
    result: {
      ...callScore(0, 0),
      feedback: {
        criteria: scored,
        exam: "ielts",
        focus: "fluencyCoherence",
        kind: "speakingMock",
        overall: { bandHigh: high, bandLow: low },
      },
      spokenSeconds: 160,
    },
    status: "completed",
    targetLanguage: "en",
    title: speaking.exam,
    unit: null,
  };

  return (
    <Learn>
      <ConversationScreen
        actions={ACTIONS}
        ask={() => null}
        buddy={null}
        conversation={conversation}
        hrefs={HREFS}
        openMock={() => {}}
      />
    </Learn>
  );
}
