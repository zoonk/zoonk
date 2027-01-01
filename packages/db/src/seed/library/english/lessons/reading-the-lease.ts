import { pt } from "../../../_utils/localize";
import { type SeedLesson } from "../../types";

/** It starts from a text, as language lessons do from B1 up. */
export const readingTheLeaseLesson: SeedLesson = {
  canDo: pt("Você vai entender as regras de um contrato de aluguel e tirar uma dúvida sobre elas."),
  description: pt("Prazo, reajuste e o que o contrato proíbe."),
  key: "reading-the-lease",
  minutes: 6,
  sentences: [
    {
      distractors: ["last", "since"],
      explanation: pt("“For” diz quanto tempo o contrato dura."),
      sentence: "The lease is for twelve months.",
      translation: pt("O contrato é de doze meses."),
      translationDistractors: [pt("desde"), pt("semanas")],
    },
    {
      distractors: ["must", "allow"],
      explanation: pt("“Am I allowed to” pergunta se uma regra permite."),
      sentence: "Am I allowed to have a cat?",
      translation: pt("Eu posso ter um gato?"),
      translationDistractors: [pt("preciso"), pt("cachorro")],
    },
  ],
  skills: ["lease-terms"],
  steps: [
    {
      content: {
        context:
          "The lease is for twelve months and starts on March 1. After the first year, the rent may go up once a year. Smoking is not allowed anywhere in the building. If you would like to have a pet, please ask the landlord before you move in.",
        options: [
          {
            feedback: pt("O texto pede para falar com o proprietário “before you move in”."),
            id: "ask",
            isCorrect: true,
            text: pt("Pedir ao proprietário antes de se mudar"),
          },
          {
            feedback: pt("O texto não proíbe: pede para falar com o proprietário antes."),
            id: "never",
            isCorrect: false,
            text: pt("Desistir, porque é proibido"),
          },
          {
            feedback: pt("O reajuste depois de um ano é do aluguel, não do animal."),
            id: "year",
            isCorrect: false,
            text: pt("Esperar o primeiro ano terminar"),
          },
        ],
        question: pt("O que você faz se quiser ter um gato?"),
      },
      kind: "multipleChoice",
    },
    { content: {}, kind: "vocabulary", word: "allowed" },
    { content: {}, kind: "reading", sentence: "Am I allowed to have a cat?" },
    {
      content: {
        cue: pt("Diga que o contrato é de doze meses."),
        partner: "Linda",
        thread: [
          {
            speaker: "them",
            text: "Did you read the lease? How long is it for?",
            translation: pt("Você leu o contrato? É de quanto tempo?"),
          },
        ],
      },
      kind: "reply",
      sentence: "The lease is for twelve months.",
    },
    {
      content: {
        cue: pt("Pergunte se você pode ter um gato."),
        partner: "Linda",
        thread: [
          {
            speaker: "them",
            text: "Did you read the lease? How long is it for?",
            translation: pt("Você leu o contrato? É de quanto tempo?"),
          },
          {
            speaker: "you",
            text: "The lease is for twelve months.",
            translation: pt("O contrato é de doze meses."),
          },
          {
            speaker: "them",
            text: "That's right. Do you have any questions about the rules?",
            translation: pt("Isso. Você tem alguma dúvida sobre as regras?"),
          },
        ],
      },
      kind: "reply",
      sentence: "Am I allowed to have a cat?",
    },
    {
      content: {
        inView: false,
        language: "en",
        prompt: pt("O contrato é de doze meses."),
        targetText: "The lease is for twelve months.",
        translation: pt("O contrato é de doze meses."),
      },
      kind: "spokenAnswer",
      sentence: "The lease is for twelve months.",
    },
  ],
  title: pt("Lendo o contrato"),
  words: [{ distractors: ["must", "asked"], translation: pt("permitido"), word: "allowed" }],
};
