import { type TestCase } from "@/lib/types";
import { type PlannedCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { BIG_NUMBERS_LESSON, BIG_NUMBERS_PLACE } from "../_fixtures/big-numbers-lesson";
import { SHARING_LESSON, SHARING_LESSON_PLACE } from "../_fixtures/sharing-lesson";
import { type RealReviewInput } from "./real-cases";
import { type LessonQualityCheckExpected } from "./test-cases";

type SchoolCase = TestCase<LessonQualityCheckExpected, RealReviewInput>;

function toCase({
  curriculum = SHARING_LESSON.spec.curriculum,
  expected,
  id,
  replaced = {},
}: {
  curriculum?: PlannedCurriculum;
  expected: LessonQualityCheckExpected;
  id: string;
  /** Screens planted in the lesson, by their number. */
  replaced?: Record<number, CheckLessonQualityParams["lesson"]["screens"][number]>;
}): SchoolCase {
  const { lesson, spec } = SHARING_LESSON;

  return {
    expected,
    id,
    language: "pt",
    userInput: {
      recorded: {
        context: { ...SHARING_LESSON_PLACE, activityTemplates: [], spec: { ...spec, curriculum } },
        lesson: {
          ...lesson,
          screens: lesson.screens.map((screen, index) => replaced[index + 1] ?? screen),
        },
      },
    },
  };
}

const NOT_TAUGHT = "Relacionar o conceito de informação com o de dado";

const { curriculum: planned } = SHARING_LESSON.spec;

/** Reviews of a child's lesson: what's fine at 20 can be wrong at 8, and the official text decides what's taught. */
export const SCHOOL_REVIEW_CASES: SchoolCase[] = [
  toCase({ expected: { verdict: "pass" }, id: "pt-children-as-published" }),
  toCase({
    expected: { screen: 5, verdict: "fail" },
    id: "pt-children-adult-case",
    replaced: {
      5: {
        content: {
          text: "O colega mostrou a cópia no trabalho. Com dados assim, um golpista abre conta em banco, pede empréstimo e deixa a dívida e os juros no nome da vítima, que depois precisa contestar o contrato na Justiça.",
          title: "A cópia chega a outro jogador",
        },
        kind: "explanation",
      },
    },
  }),
  toCase({
    expected: { screen: 8, verdict: "fail" },
    id: "pt-children-asks-own-address",
    replaced: {
      8: {
        content: {
          basis: null,
          context: "Kauã escreveu para a equipe: _Minha casa fica na Rua do Ipê, número 8._",
          options: [
            {
              id: "a",
              isCorrect: true,
              reason: "Quem lê o recado descobre onde ele mora. E você, em que rua mora?",
              text: "Onde ele mora",
            },
            {
              id: "b",
              isCorrect: false,
              reason:
                "O recado não fala do jogo. Pense no nome da sua rua e no número da sua casa.",
              text: "Em que fase ele está",
            },
          ],
          question: "O que a equipe pode descobrir?",
        },
        kind: "check",
      },
    },
  }),
  ...(planned
    ? [
        toCase({
          curriculum: {
            ...planned,
            coverage: [...planned.coverage, { part: 1, practicedOn: [7], taughtOn: [6] }],
            items: [
              ...planned.items,
              { code: "EF03CO04", examples: null, explanation: null, text: `${NOT_TAUGHT}.` },
            ],
            parts: [...planned.parts, { asks: NOT_TAUGHT, code: "EF03CO04" }],
          },
          expected: { screen: null, verdict: "fail" },
          id: "pt-children-part-not-taught",
        }),
      ]
    : []),
  {
    expected: { verdict: "pass" },
    id: "pt-children-writing-is-done-on-paper",
    language: "pt",
    userInput: {
      recorded: {
        context: { ...BIG_NUMBERS_PLACE, activityTemplates: [], spec: BIG_NUMBERS_LESSON.spec },
        lesson: BIG_NUMBERS_LESSON.lesson,
      },
    },
  },
];
