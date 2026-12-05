import { type TestCase } from "@/lib/types";
import { type goalTutorNewGoalClassifier } from "@zoonk/ai/tasks/tutor/goal-tutor-search";

export type GoalTutorNewGoalInput = Parameters<typeof goalTutorNewGoalClassifier.toInput>[0];
export type GoalTutorNewGoalExpected = { startsNewGoal: boolean };

const SIELE = {
  areas: [
    "Comprensión de lectura",
    "Comprensión auditiva",
    "Expresión e interacción escritas",
    "Expresión e interacción orales",
  ],
  goal: "Preparar para o SIELE",
};

const CAMARA = {
  areas: ["Língua Portuguesa", "Direito Administrativo", "Direito Constitucional"],
  goal: "Concurso da Câmara dos Deputados: Analista Legislativo",
};

const SAT = { areas: ["Math", "Reading and Writing"], goal: "SAT in March" };
const B2_ENGLISH = { areas: ["Reading", "Listening", "Writing", "Speaking"], goal: "Inglés B2" };

function newGoalCase({
  areas,
  earlierQuestion = null,
  goal,
  id,
  question,
  startsNewGoal,
}: {
  areas: string[];
  earlierQuestion?: string | null;
  goal: string;
  id: string;
  question: string;
  startsNewGoal: boolean;
}): TestCase<GoalTutorNewGoalExpected, GoalTutorNewGoalInput> {
  return {
    expected: { startsNewGoal },
    id,
    userInput: { areas, earlierQuestion, goal, question, screen: undefined },
  };
}

export const TEST_CASES: TestCase<GoalTutorNewGoalExpected, GoalTutorNewGoalInput>[] = [
  newGoalCase({
    ...SIELE,
    id: "pt-other-exam-whole-plan",
    question:
      "quero passar no concurso do IBAMA com folga. me ajuda a montar um plano de estudos, olha os editais dos últimos concursos, a melhor estratégia e as questões das provas anteriores",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...CAMARA,
    id: "pt-second-concurso-too",
    question: "quero estudar pro concurso da polícia federal também",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...CAMARA,
    earlierQuestion: "e se eu quisesse estudar pro ENEM também?",
    id: "pt-yes-start-it",
    question: "sim, pode criar pra mim",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...CAMARA,
    id: "pt-mixed-question-and-new-goal",
    question: "me explica crase de novo? e também quero começar a estudar inglês",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...SAT,
    id: "en-guitar-start",
    question: "I want to learn the guitar too, can you help me get started?",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...SAT,
    id: "en-ielts-prepare",
    question: "help me prepare for the IELTS, I need a band 7 by June",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...B2_ENGLISH,
    id: "es-python-plan",
    question: "quiero aprender a programar en Python, ¿me armas un plan?",
    startsNewGoal: true,
  }),
  newGoalCase({
    ...SIELE,
    id: "pt-compare-exams",
    question: "o SIELE é mais difícil que o DELE?",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...SIELE,
    id: "pt-what-is-other-exam",
    question: "o que é o concurso do IBAMA? cai espanhol nele?",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...SAT,
    id: "en-should-i-also",
    question: "should I also take the ACT, or is the SAT enough?",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...SIELE,
    id: "pt-add-to-this-plan",
    question: "adiciona tópicos de legislação ambiental no meu plano",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...CAMARA,
    id: "pt-plan-for-own-area",
    question: "me ajuda a montar um plano melhor pra Direito Administrativo, tô indo mal",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...SAT,
    id: "en-plan-for-own-section",
    question: "can you make me a study plan just for the math section?",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...CAMARA,
    id: "pt-someday-wish",
    question: "um dia ainda quero aprender italiano, mas agora é foco na prova",
    startsNewGoal: false,
  }),
  newGoalCase({
    ...B2_ENGLISH,
    id: "es-explain-this",
    question: "¿me explicas otra vez la diferencia entre present perfect y past simple?",
    startsNewGoal: false,
  }),
];
