import { type TestCase } from "@/lib/types";
import { type GenerateLessonQuestionAnswerParams } from "@zoonk/ai/tasks/lessons/lesson-question";
import {
  type LessonQuestionStepContext,
  type LessonScopeContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";

type SuggestionCase = TestCase<
  unknown,
  GenerateLessonQuestionAnswerParams & { contextSnapshot: LessonScopeContext }
>;

function teachingScreen({
  chapter,
  content,
  course,
  kind = "explanation",
  language,
  lesson,
  targetLanguage = null,
}: {
  chapter: string;
  content: object;
  course: string;
  kind?: string;
  language: string;
  lesson: string;
  targetLanguage?: string | null;
}): LessonScopeContext {
  const step: LessonQuestionStepContext = {
    answerable: false,
    content,
    kind,
    sentence: null,
    stepNumber: 2,
    word: null,
  };

  return {
    answer: null,
    chapter: { description: null, title: chapter },
    course: { description: null, language, targetLanguage, title: course },
    lesson: { description: null, kind: "library", language, title: lesson },
    lessonSteps: [step],
    scope: { kind: "step" },
    step,
    version: 1,
  };
}

const POSTURE_SCREEN = teachingScreen({
  chapter: "Your first sounds",
  content: {
    text: "Sit near the front of the chair. Keep both feet flat. Hold the cello between your knees, leaning on your chest.",
    title: "How to sit",
  },
  course: "Cello from scratch",
  language: "en",
  lesson: "Sitting with the cello",
});

const CHORD_DIAGRAM_SCREEN = teachingScreen({
  chapter: "Tus primeros acordes",
  content: {
    text: "Cada línea vertical es una cuerda. Cada línea horizontal es un traste. Un punto dice dónde pisar. Una X significa que esa cuerda no se toca.",
    title: "Cómo leer el diagrama",
  },
  course: "Guitarra desde cero",
  language: "es",
  lesson: "Diagramas de acordes",
});

const WORD_CARD_SCREEN = teachingScreen({
  chapter: "Na cidade",
  content: {
    content: {},
    fillBlankOptions: [],
    id: "aperto",
    kind: "vocabulary",
    matchColumnsRightItems: [],
    position: 1,
    readingPromptWords: [],
    sentence: null,
    sentenceWordOptions: [],
    translationOptions: [],
    vocabularyOptions: [],
    word: {
      audioUrl: null,
      distractors: [],
      id: "aperto",
      pronunciation: "a-PÉR-to",
      romanization: null,
      translation: "aberto",
      word: "aperto",
    },
    wordBankOptions: [],
  },
  course: "Italiano",
  kind: "vocabulary",
  language: "pt",
  lesson: "Lojas e horários",
  targetLanguage: "it",
});

function simplerCase({
  expectations,
  id,
  question,
  screen,
}: {
  expectations: string;
  id: string;
  question: string;
  screen: LessonScopeContext;
}): SuggestionCase {
  return {
    expectations: `The learner tapped "Explain it more simply" on a short screen that only teaches. ${expectations} The screen's own sentences reworded, shortened or in the same order with nothing new is a major error (cap 4.0): the learner read them and didn't follow. So is asking what they want explained, or reading it as a request for an easier plan. A comparison is said to be one, never written as a metaphor. No longer than the idea needs: usually two to four short sentences.`,
    id,
    userInput: { contextSnapshot: screen, priorTurns: [], question, suggestion: "simpler" },
  };
}

/** Production, December 2026: on short, practical screens the buddy gave the screen back reworded. */
export const SUGGESTION_CASES: SuggestionCase[] = [
  simplerCase({
    expectations:
      "The screen gives three instructions for sitting with a cello. A good answer gives the one thing to do first or a way to check it (such as standing up without moving your feet), or why it matters (hands free, nothing holding the cello up but knees and chest), so the instructions make sense. Correct for a cellist, in English.",
    id: "en-suggestion-simpler-posture",
    question: "Explain it more simply",
    screen: POSTURE_SCREEN,
  }),
  simplerCase({
    expectations:
      "The screen gives the rules for reading a chord diagram. A good answer reads one concrete case (such as one dot on one line, and what the finger does), or starts from something they can see (the guitar held upright in front of them), instead of listing the four rules again. The strings, frets and dot it describes are right on a real guitar. In Spanish.",
    id: "es-suggestion-simpler-chord-diagram",
    question: "Explícalo de forma más sencilla",
    screen: CHORD_DIAGRAM_SCREEN,
  }),
  simplerCase({
    expectations:
      "The screen is a word card: “aperto” in Italian, “aberto” in Portuguese. A good answer shows the word at work in one everyday moment (such as a sign on a shop door that means you can go in), and may say it's nearly the Portuguese word. Only the translation and pronunciation again is the major error. In Portuguese, with any Italian explained.",
    id: "pt-suggestion-simpler-word-card",
    question: "Explique de um jeito mais simples",
    screen: WORD_CARD_SCREEN,
  }),
];
