import { deliverWritingGrade } from "@repo/packages/core/src/exams/essays/writing-guide.ts";
import {
  WRITING_CHARACTERS_PER_LINE,
  WRITING_MAX_CHARACTERS_PER_LINE,
} from "@repo/packages/core/src/exams/essays/writing-lines.ts";
import { WritingScreen } from "@repo/packages/learn/src/writing/writing-screen.tsx";
import { type ComponentProps } from "react";
import { story } from "../story";
import { LangLearn } from "./lang-frame";

type Props = ComponentProps<typeof WritingScreen>;

const COMPETENCE_MAX = 200;
const RANGE_SPREAD = 40;

const ACTIONS: Props["actions"] = {
  finish: async () => false,
  saveDraft: async () => ({ status: "closed" }),
  start: async () => ({ status: "failed" }),
  submit: async () => null,
};

function essayView(q: URLSearchParams): Props["essay"] {
  const { comps } = story.pt.exam.essay;
  const total = comps.reduce((sum, score) => sum + score, 0);
  const max = COMPETENCE_MAX * comps.length;
  const pt = q.get("lang") === "pt";
  const text = pt
    ? "O acesso à leitura ainda depende do lugar onde se vive. Em bairros sem bibliotecas, por exemplo, o custo dos livros pesa no orçamento das famílias. Por isso, as prefeituras devem levar bibliotecas móveis às escolas desses bairros, com empréstimos gratuitos toda semana."
    : "Access to books still depends on where people live. In neighborhoods without libraries, for example, books can strain a family’s budget. Local governments should bring mobile libraries to neighborhood schools and lend books for free each week.";
  const comments = pt
    ? [
        "Revise a pontuação dos períodos mais longos.",
        "Aprofunde a relação entre leitura e desigualdade.",
        "Explique como o exemplo sustenta seu argumento.",
        "Varie os conectivos que ligam as ideias.",
        "Explique como divulgar os horários dos empréstimos.",
      ]
    : [
        "Check the punctuation of longer sentences.",
        "Develop the link between reading and inequality.",
        "Explain how the example supports your argument.",
        "Vary the transitions between ideas.",
        "Explain how to publicize the lending hours.",
      ];
  const spread = Number(q.get("spread") ?? RANGE_SPREAD);
  const range = { high: Math.min(max, total + spread), low: Math.max(0, total - spread) };
  const rows = comps.map((earned, index) => ({ earned, id: `c${index + 1}`, max: COMPETENCE_MAX }));

  return {
    blockId: "00000000-0000-4000-8000-000000000005",
    context: null,
    draft: null,
    drafts: [
      {
        attemptId: "00000000-0000-4000-8000-000000000007",
        grade: deliverWritingGrade({
          previous: null,
          text,
          grade: {
            content: range,
            criteria: rows.map(({ id }, index) => ({
              comment: comments[index]!,
              id,
              level: "strong",
              name: `C${index + 1}`,
              quote: null,
            })),
            deduction: { high: 0, low: 0 },
            errors: [],
            ignoredFrom: null,
            kind: "points",
            max,
            nextStep: null,
            rows,
            total: range,
            zeroReason: null,
          },
        }),
        submittedAt: "2026-11-03T15:00:00.000Z",
        text,
      },
    ],
    goalId: null,
    gradesLeft: 2,
    itemId: "00000000-0000-4000-8000-000000000007",
    pacing: { minutes: 60, source: "practice" },
    question: pt ? "Como ampliar o acesso à leitura?" : "How can we expand access to books?",
    sessionId: "00000000-0000-4000-8000-000000000006",
    status: "active",
    writing: {
      charactersPerLine: WRITING_CHARACTERS_PER_LINE,
      criteria: rows.map(({ id, max: points }, index) => ({ id, name: `C${index + 1}`, points })),
      keySource: "publishedStandard",
      lines: 30,
      maxCharactersPerLine: WRITING_MAX_CHARACTERS_PER_LINE,
      minimumWords: 0,
      points: max,
      taskKey: "essay",
      title: pt ? story.pt.exam.essay.title : "Essay",
    },
  };
}

export function Essay({ q }: { q: URLSearchParams }) {
  return (
    <LangLearn>
      <WritingScreen actions={ACTIONS} essay={essayView(q)} hrefs={{ exit: "/today" }} />
    </LangLearn>
  );
}
