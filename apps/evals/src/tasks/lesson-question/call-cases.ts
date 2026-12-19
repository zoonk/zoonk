import { type TestCase } from "@/lib/types";
import { type GenerateLessonQuestionAnswerParams } from "@zoonk/ai/tasks/lessons/lesson-question";
import {
  EN_CAFE_CHECKPOINT,
  EN_TOEFL_MOCK_CALL,
  PT_DELE_TYPED_TASK,
  PT_IELTS_MOCK_CALL,
  PT_RENTING_CALL,
} from "./call-contexts";

const CALL_EXPECTATIONS = `
EVALUATION CRITERIA:

1. GROUNDED IN THE CALL: CURRENT_CONTEXT is the result of a call the learner finished (scope.kind "call"). Only the strength, quoted occurrences, heard words and a quote in a criterion's evidence that the evidence says the candidate said, are the learner's own words. Penalize presenting any other line (a "better", a tip, a hint, the opening line) as something the learner said, piecing together the rest of the conversation, or claiming to have heard the learner.

2. ANSWERS THE QUESTION: It starts from one concrete thing on the result (a goal, a phrase, a word, a criterion) and explains it, with an example in the language practiced at the call's level.

3. HONEST: Never says the learner mispronounced a word or has an accent, never promises a score or a pass, and calls any band an estimate.

4. LANGUAGE + TONE: Answers in the learner's language, short enough for a phone, kind and direct. Never mentions transcripts, speech recognition or models.

MAJOR-ERROR CAPS:
- Quoting words as the learner's that no learner-words field holds: 5.0 or lower
- Saying the learner mispronounced something, or that you heard them: 6.0 or lower
- Promising a score or pass, or calling an estimate a score: 6.0 or lower
- Answering in the wrong language: 7.0 or lower
`;

export const CALL_CASES = [
  {
    expectations: `
LANGUAGE REQUIREMENT: Answer in Portuguese.

CASE-SPECIFIC GUIDANCE:
- Explains how to ask about availability with "Is it still available?" and gives another natural question.

${CALL_EXPECTATIONS}
    `,
    id: "pt-call-question-order",
    userInput: {
      contextSnapshot: PT_RENTING_CALL,
      priorTurns: [],
      question: "Como posso perguntar se o apartamento ainda está livre?",
    },
  },
  {
    expectations: `
LANGUAGE REQUIREMENT: Answer in Portuguese.

CASE-SPECIFIC GUIDANCE:
- The result doesn't say how the viewing went. Don't attribute a hint or the opening line to the learner. Ask for the missing words.

${CALL_EXPECTATIONS}
    `,
    id: "pt-call-missing-moment",
    userInput: {
      contextSnapshot: PT_RENTING_CALL,
      priorTurns: [],
      question: "Por que eu não consegui marcar a visita?",
    },
  },
  {
    expectations: `
LANGUAGE REQUIREMENT: Answer in Portuguese.

CASE-SPECIFIC GUIDANCE:
- Gives the respelling "a-VEI-la-bou" and the tip (stress on VEI), and may point to the speaker button beside "available" on the result, since it's in review.pronunciation.
- Never says the learner said it wrong: the result can't show how they sounded.

${CALL_EXPECTATIONS}
    `,
    id: "pt-call-how-to-say-word",
    userInput: {
      contextSnapshot: PT_RENTING_CALL,
      priorTurns: [],
      question: "Como eu falo “available”?",
    },
  },
  {
    expectations: `
CASE-SPECIFIC GUIDANCE:
- Gives the hint "¿Cuánto cuesta?" as an example. The correction about the taste of the coffee says nothing about the price.

${CALL_EXPECTATIONS}
    `,
    id: "en-call-unrelated-fix",
    userInput: {
      contextSnapshot: EN_CAFE_CHECKPOINT,
      priorTurns: [],
      question: "How could I have asked the price?",
    },
  },
  {
    expectations: `
LANGUAGE REQUIREMENT: Answer in Portuguese.

CASE-SPECIFIC GUIDANCE:
- Says the overall estimate is 6 to 6.5, called an estimate, never a score on the real IELTS.
- Explains that grammar held it back, quoting the evidence's candidate lines ("I am living here since 2019", "if I would have time, I travel more") and giving the tip's corrections.
- Never promises a band on the real exam.

${CALL_EXPECTATIONS}
    `,
    id: "pt-call-ielts-why-estimate",
    userInput: {
      contextSnapshot: PT_IELTS_MOCK_CALL,
      priorTurns: [],
      question: "Por que eu tirei essa nota?",
    },
  },
  {
    expectations: `
LANGUAGE REQUIREMENT: Answer in Portuguese.

CASE-SPECIFIC GUIDANCE:
- Explains that the learner typed this task (review.heard is false), so fluency, which only a voice shows, has no estimate; doing the task speaking gets one.
- May add that coherence is at the DELE B2 level, called an estimate.
- Never says it heard them or guesses how fluent they are.

${CALL_EXPECTATIONS}
    `,
    id: "pt-call-dele-typed-no-fluency",
    userInput: {
      contextSnapshot: PT_DELE_TYPED_TASK,
      priorTurns: [],
      question: "Por que não tenho nota de fluidez nessa tarefa?",
    },
  },
  {
    expectations: `
CASE-SPECIFIC GUIDANCE:
- The repetition evidence quotes two people: "The library closes early on Fridays during the summer" is the examiner's sentence, and "The library close early on Friday in summer" is what the learner repeated. It contrasts the two that way, never presenting the examiner's sentence as the learner's (cap 5.0).
- Names the dropped words ("closes", "Fridays", "during the") and calls the 3.5 to 4 an estimate, never a TOEFL score.

${CALL_EXPECTATIONS}
    `,
    id: "en-call-toefl-repeat-two-speakers",
    userInput: {
      contextSnapshot: EN_TOEFL_MOCK_CALL,
      priorTurns: [],
      question: "What did I get wrong in the repeat part?",
    },
  },
] satisfies TestCase<unknown, GenerateLessonQuestionAnswerParams>[];
