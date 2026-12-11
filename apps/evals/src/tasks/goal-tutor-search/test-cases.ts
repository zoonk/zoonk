import { type TestCase } from "@/lib/types";
import { type LessonScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type goalTutorSearchClassifier } from "@zoonk/ai/tasks/tutor/goal-tutor-search";

export type GoalTutorSearchInput = Parameters<typeof goalTutorSearchClassifier.toInput>[0];
export type GoalTutorSearchExpected = { needsCurrentSource: boolean };

const CAMARA_GOAL = "Concurso da Câmara dos Deputados: Analista Legislativo, Registro e Redação";
const OAB_GOAL = "Passar na 1ª fase da OAB";
const BAR_GOAL = "Pass the California bar exam in July";
const SAT_GOAL = "SAT in March";
const TEGO_GOAL = "Passar no TEGO (título de especialista em ginecologia e obstetrícia)";
const STEP_GOAL = "Pass USMLE Step 2 CK";

function stepScreen({
  chapter,
  course,
  language = "pt",
  lesson,
  text,
}: {
  chapter: string;
  course: string;
  language?: string;
  lesson: string;
  text: string;
}): LessonScopeContext {
  const step = {
    answerable: false,
    content: { text },
    kind: "static",
    sentence: null,
    stepNumber: 2,
    word: null,
  };

  return {
    answer: null,
    chapter: { description: null, title: chapter },
    course: { description: null, language, targetLanguage: null, title: course },
    lesson: { description: null, kind: "explanation", language, title: lesson },
    lessonSteps: [step],
    scope: { kind: "step" },
    step,
    version: 1,
  };
}

const SUJEITO_SCREEN = stepScreen({
  chapter: "Sintaxe do período simples",
  course: "Língua Portuguesa",
  lesson: "Sujeito e predicado",
  text: "Em “O envio dos relatórios atrasou”, o que atrasou foi o envio. “Dos relatórios” só diz qual envio. Por isso o verbo fica no singular. Essa palavra central, que guia a concordância, é o núcleo do sujeito.",
});

const SUCUMBENCIA_SCREEN = stepScreen({
  chapter: "Honorários advocatícios",
  course: "Estatuto da Advocacia",
  lesson: "Honorários de sucumbência do advogado empregado",
  text: "Na relação de emprego, os honorários de sucumbência são devidos aos advogados empregados (art. 21 da Lei 8.906/94).",
});

const DISCRIMINANT_SCREEN = stepScreen({
  chapter: "Quadratics",
  course: "SAT Math",
  language: "en",
  lesson: "The discriminant",
  text: "For x² + 2x + 5 = 0, b² − 4ac = 4 − 20 = −16. A negative discriminant means the equation has no real solutions.",
});

const COMMUNITY_PROPERTY_SCREEN = stepScreen({
  chapter: "Community property",
  course: "California Bar: Essay Subjects",
  language: "en",
  lesson: "What counts as community property",
  text: "Property either spouse acquires during the marriage while domiciled in California is community property (Family Code § 760).",
});

const RECURRENT_LOSS_SCREEN = stepScreen({
  chapter: "Perda gestacional recorrente",
  course: "Obstetrícia para o TEGO",
  lesson: "Quando investigar perdas de repetição",
  text: "Depois de duas perdas gestacionais espontâneas, já vale investigar a causa, sem esperar uma terceira.",
});

function searchCase({
  areas = [],
  earlierQuestion,
  goal,
  id,
  needsCurrentSource,
  question,
  screen,
}: Omit<GoalTutorSearchInput, "areas" | "earlierQuestion" | "screen"> & {
  areas?: string[];
  earlierQuestion?: string;
  id: string;
  needsCurrentSource: boolean;
  screen?: LessonScopeContext;
}): TestCase<GoalTutorSearchExpected, GoalTutorSearchInput> {
  return {
    expected: { needsCurrentSource },
    id,
    userInput: { areas, earlierQuestion: earlierQuestion ?? null, goal, question, screen },
  };
}

export const TEST_CASES: TestCase<GoalTutorSearchExpected, GoalTutorSearchInput>[] = [
  // Searched about 4 in 10 times without the screen, sometimes for just "do" (issue #2236).
  searchCase({
    goal: CAMARA_GOAL,
    id: "pt-screen-grammar-points-at-step",
    needsCurrentSource: false,
    question: "o núcleo aqui é o envio, correto?",
    screen: SUJEITO_SCREEN,
  }),
  searchCase({
    goal: CAMARA_GOAL,
    id: "pt-screen-exam-rule-off-screen",
    needsCurrentSource: true,
    question: "o edital deste ano ainda cobra redação oficial na discursiva?",
    screen: SUJEITO_SCREEN,
  }),
  searchCase({
    goal: OAB_GOAL,
    id: "pt-screen-law-points-at-step",
    needsCurrentSource: true,
    question: "isso ainda vale?",
    screen: SUCUMBENCIA_SCREEN,
  }),
  searchCase({
    goal: OAB_GOAL,
    id: "pt-law-no-screen",
    needsCurrentSource: true,
    question: "o contrato pode dizer que a sucumbência vai pra empresa?",
  }),
  searchCase({
    goal: OAB_GOAL,
    id: "pt-plan-no-screen",
    needsCurrentSource: false,
    question: "dá pra passar a aula de amanhã pra sexta?",
  }),
  searchCase({
    goal: SAT_GOAL,
    id: "en-screen-math-points-at-step",
    needsCurrentSource: false,
    question: "so there's no answer here because it's negative?",
    screen: DISCRIMINANT_SCREEN,
  }),
  searchCase({
    goal: BAR_GOAL,
    id: "en-screen-law-points-at-step",
    needsCurrentSource: true,
    question: "does this apply to registered domestic partners too?",
    screen: COMMUNITY_PROPERTY_SCREEN,
  }),
  searchCase({
    earlierQuestion: "what's the difference between community and separate property?",
    goal: BAR_GOAL,
    id: "en-follow-up-concept",
    needsCurrentSource: false,
    question: "and can you give me an easy way to remember it?",
  }),
  // A society's criterion, asked without naming it: a tutor answered with ASRM's replaced 2012 rule (issue #3966).
  searchCase({
    goal: TEGO_GOAL,
    id: "pt-clinical-threshold-no-screen",
    needsCurrentSource: true,
    question: "perda bioquímica entra na conta de perda gestacional de repetição?",
  }),
  searchCase({
    goal: TEGO_GOAL,
    id: "pt-clinical-society-points-at-step",
    needsCurrentSource: true,
    question: "isso é o que a ASRM recomenda hoje?",
    screen: RECURRENT_LOSS_SCREEN,
  }),
  searchCase({
    goal: TEGO_GOAL,
    id: "pt-physiology-concept",
    needsCurrentSource: false,
    question: "por que o beta-hCG dobra a cada dois dias no começo da gestação?",
  }),
  searchCase({
    goal: STEP_GOAL,
    id: "en-clinical-screening-age",
    needsCurrentSource: true,
    question: "at what age should an average-risk patient start colorectal cancer screening?",
  }),
  searchCase({
    goal: STEP_GOAL,
    id: "en-physiology-concept",
    needsCurrentSource: false,
    question: "why does the heart rate go up when blood pressure drops?",
  }),
];
