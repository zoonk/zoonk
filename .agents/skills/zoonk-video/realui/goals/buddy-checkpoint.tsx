// The stage fight opens on /challenge and ends on /checkpoint.
import { getCheckpointMinutes } from "@repo/packages/core/src/checkpoints/checkpoint-minutes.ts";
import { getCheckpointReward } from "@repo/packages/core/src/checkpoints/checkpoint-reward.ts";
import {
  FIGHT_QUESTIONS,
  getPassMark,
  hasPassedCheckpoint,
} from "@repo/packages/core/src/checkpoints/checkpoint-rules.ts";
import { scoreAnswers } from "@repo/packages/core/src/sessions/brain-power.ts";
import { ChallengeScreen } from "@repo/packages/learn/src/challenge/challenge-screen.tsx";
import { CheckpointScreen } from "@repo/packages/learn/src/checkpoints/checkpoint-screen.tsx";
import { type ComponentProps, useEffect } from "react";
import { actions } from "../learn/common";
import { type Lang, story } from "../story";
import { buddyStatus, tabBuddy } from "./buddy-energy";
import { Learn } from "./shell";

type ChallengeProps = ComponentProps<typeof ChallengeScreen>;
type CheckpointProps = ComponentProps<typeof CheckpointScreen>;
type Checkpoint = CheckpointProps["checkpoint"];

type Choice = { options: string[]; right: number; text?: string; context?: string };
const OPTIONS: Record<Lang, Choice[]> = {
  en: [
    { options: ["3", "5", "7", "15"], right: 1 },
    {
      context:
        "Every new highway draws more drivers. Within a year, traffic is back where it started.",
      options: [
        "Wider roads save fuel.",
        "Traffic grows to fill new roads.",
        "Few people drive.",
        "Traffic is seasonal.",
      ],
      right: 1,
    },
    { options: ["$48", "$50", "$52", "$60"], right: 1 },
    {
      context: "The rains failed. ___, the harvest was small.",
      options: ["However", "For example", "As a result", "Similarly"],
      right: 2,
    },
    {
      context: "12   The researchers tried a novel approach.",
      options: ["new", "fictional", "long", "famous"],
      right: 0,
    },
    { text: "What is 15% of 60?", options: ["6", "9", "12", "15"], right: 1 },
    { text: "If 5x = 40, what is x?", options: ["5", "8", "35", "45"], right: 1 },
  ],
  pt: [
    { options: ["R$ 96", "R$ 100", "R$ 105", "R$ 120"], right: 1 },
    {
      context: "Compramos por impulso e logo descartamos o que nem chegamos a usar.",
      options: [
        "A falta de oferta",
        "O consumo sem reflexão",
        "O preço dos produtos",
        "A escassez de lojas",
      ],
      right: 1,
    },
    { options: ["10%", "19%", "20%", "21%"], right: 1 },
    {
      context: "Brasília, capital do Brasil, fica no Centro-Oeste.",
      options: [
        "Separa um aposto",
        "Isola um vocativo",
        "Marca a omissão de um verbo",
        "Separa orações coordenadas",
      ],
      right: 0,
    },
    {
      context: "Efêmero brilho do sol, que em um instante se apaga.",
      options: ["passageiro", "eterno", "delicado", "obscuro"],
      right: 0,
    },
    { text: "Quanto é 15% de 60?", options: ["6", "9", "12", "15"], right: 1 },
    { text: "Se 5x = 40, qual é o valor de x?", options: ["5", "8", "35", "45"], right: 1 },
  ],
};

const PASS_MARK = getPassMark(FIGHT_QUESTIONS);
const REWARD = getCheckpointReward({ kind: "boss", owned: ["round"] });
const ORDER = [0, 1, 4, 2, 3, 5, 6].slice(0, FIGHT_QUESTIONS);
const START = [true, true, false];
const WIN = [
  ...START,
  ...Array.from({ length: PASS_MARK - START.filter(Boolean).length }, () => true),
];
const correct = WIN.filter(Boolean).length;
const RESULT = {
  correct,
  passed: hasPassedCheckpoint({ correct, passMark: PASS_MARK }),
  total: WIN.length,
};
const earned =
  REWARD.brainPower +
  scoreAnswers({
    answers: WIN.map((isCorrect) => ({ isCorrect, material: "new", priorRightAnswers: 0 })),
  }).brainPower;

function topics(lang: Lang) {
  return story[lang].exam.subjects.flatMap((subject) =>
    subject.often.map((name) => ({ name, subject: subject.name })),
  );
}

function challengeView(lang: Lang, won: boolean): ChallengeProps["challenge"] {
  return {
    access: "open",
    blockId: won ? "block" : null,
    call: null,
    goalId: "exam",
    kind: "boss",
    locked: false,
    minutes: getCheckpointMinutes(FIGHT_QUESTIONS),
    passMark: PASS_MARK,
    stage: 1,
    planItemId: "boss-0",
    questions: FIGHT_QUESTIONS,
    recordings: 0,
    reinforcementLessons: 0,
    rematch: false,
    result: won ? RESULT : null,
    reward: REWARD,
    status: won ? "done" : "ready",
    title: story[lang].exam.title,
    topics: topics(lang),
  };
}

function question(
  lang: Lang,
  index: number,
  answered: { blank: boolean; isCorrect: boolean } | null,
): Checkpoint["questions"][number] {
  const choice = OPTIONS[lang][index]!;

  return {
    answered,
    capsuleKey: null,
    citation: null,
    context: choice.context ?? null,
    drill: null,
    entry: null,
    format: "multipleChoice",
    image: null,
    itemId: `item-${index}`,
    key: null,
    mistakeId: null,
    options: choice.options,
    left: null,
    question: choice.text ?? story[lang].exam.mistakes[index]![0],
    quoted: false,
    right: null,
    select: 1,
    set: null,
    skillId: `skill-${index}`,
    unit: null,
    visual: null,
  };
}

function checkpointView(lang: Lang, won: boolean): Checkpoint {
  const verdicts = won ? WIN : START;
  const questions = ORDER.map((index, position) => {
    const isCorrect = verdicts[position];
    return question(lang, index, isCorrect === undefined ? null : { blank: false, isCorrect });
  });

  return {
    answeredQuestions: questions.flatMap(({ answered, itemId }) =>
      answered ? [{ isCorrect: answered.isCorrect, itemId }] : [],
    ),
    blockId: "block",
    checklist: [],
    endedWithoutQuestions: false,
    kind: "boss",
    mock: false,
    passMark: PASS_MARK,
    stage: 1,
    planItemId: "boss-0",
    questions,
    reinforcementLessons: 0,
    rematch: false,
    result: won ? { ...RESULT, brainPower: earned, wins: 1 } : null,
    retry: null,
    reward: won ? { ...REWARD, brainPower: earned } : REWARD,
    sessionId: "session",
    status: won ? "completed" : "active",
    timeLimitMinutes: null,
    title: null,
    trueFalseLabels: "trueFalse",
  };
}

/** Picks an option, then confirms it, as the learner's taps would. */
function Taps({ confirm, pick }: { confirm: boolean; pick: number | null }) {
  useEffect(() => {
    if (pick === null) return;
    const timers = [
      setTimeout(
        () =>
          document
            .querySelectorAll<HTMLElement>("[data-slot=checkpoint-question] button")
            [pick - 1]?.click(),
        120,
      ),
    ];
    if (confirm) {
      timers.push(
        setTimeout(
          () => document.querySelector<HTMLElement>('button[aria-keyshortcuts="Enter"]')?.click(),
          320,
        ),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [confirm, pick]);
  return null;
}

function Duel({ lang, q, won }: { lang: Lang; q: URLSearchParams; won: boolean }) {
  const checkpoint = checkpointView(lang, won);
  const pick = q.get("pick") ? Number(q.get("pick")) : null;
  const buddy = tabBuddy(buddyStatus({ energy: 82, lang, studied: true }));

  const checkpointActions = actions<CheckpointProps["actions"]>({
    answer: async ({ answer, itemId }) => {
      const index = Number(itemId.split("-")[1]);
      const right = OPTIONS[lang][index]?.right;
      return {
        isCorrect: "selectedIndex" in answer && answer.selectedIndex === right,
        reinforcementLessons: null,
        transcript: null,
      };
    },
  });

  return (
    <>
      <CheckpointScreen
        actions={checkpointActions}
        buddy={buddy}
        checkpoint={checkpoint}
        hrefs={{ challenge: (id) => `/challenge/${id}`, continue: "/today", exit: "/today" }}
        soundsEnabled={false}
      />
      {!won && <Taps confirm={q.get("confirm") === "1"} pick={pick} />}
    </>
  );
}

function Intro({ lang, won }: { lang: Lang; won: boolean }) {
  return (
    <ChallengeScreen
      actions={actions<ChallengeProps["actions"]>({})}
      challenge={challengeView(lang, won)}
      hrefs={{ exit: "/today", open: won ? "/checkpoint/block" : null }}
      soundsEnabled={false}
    />
  );
}

/** `state`: intro (the challenge page), question (mid-duel; `pick=<1-4>`, `confirm=1`), won (the result), won-intro. */
export function Checkpoint({ lang, q, state }: { lang: Lang; q: URLSearchParams; state: string }) {
  return (
    <Learn>
      {state === "intro" && <Intro lang={lang} won={false} />}
      {state === "won-intro" && <Intro lang={lang} won />}
      {(state === "question" || state === "answering") && <Duel lang={lang} q={q} won={false} />}
      {state === "won" && <Duel lang={lang} q={q} won />}
    </Learn>
  );
}
