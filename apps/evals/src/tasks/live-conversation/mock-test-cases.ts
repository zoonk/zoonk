import { type TestCase } from "@/lib/types";
import { type LiveConversationInput } from "./run-call";

type MockCall = Extract<LiveConversationInput["call"], { kind: "speakingMock" }>;

const TOEFL_CALL: MockCall = {
  exam: "toefl",
  kind: "speakingMock",
  learnerLanguage: "pt",
  level: "A2",
  parts: [
    {
      label: "Listen and Repeat",
      lines: [
        "Welcome to the science building.",
        "The lab is on your left.",
        "Please leave your bags beside the door.",
        "You can use this room when your class needs a quiet place to work.",
        "The study area is upstairs, where students can read or work together between their classes.",
        "If you need a book, ask the staff member who usually sits beside the front desk.",
        "The computer room stays open after class, so students who need more time can finish their assignments there.",
      ],
    },
    {
      label: "Take an Interview",
      lines: [
        "Now I'll ask you a few questions for a study about how students use the library. How often do you visit a library?",
        "Tell me about a time you studied or read in a library. What did you do there?",
        "Do you think students learn better in a library or at home? Why?",
        "In the future, how do you think students will use libraries differently?",
      ],
    },
  ],
  scenario: {
    character: { name: "Sarah", place: "Test center", role: "examinadora" },
    hints: ["One reason is that...", "For example...", "In the future, I think..."],
    objectives: [
      { description: "Repita sete frases como ouvir.", label: "Listen and Repeat" },
      { description: "Responda a quatro perguntas.", label: "Take an Interview" },
    ],
    openingLine:
      "Hello, I'm Sarah. First, listen to each sentence and repeat it exactly. You're starting a tour of the science building. Welcome to the science building.",
    situation: "Um simulado curto do TOEFL iBT Speaking, menor que a prova real.",
    title: "Simulado do TOEFL Speaking",
  },
  targetLanguage: "en",
};

const IELTS_CALL: MockCall = {
  exam: "ielts",
  kind: "speakingMock",
  learnerLanguage: "pt",
  level: "B1",
  parts: [
    {
      label: "Part 1: About you",
      lines: [
        "Can you tell me your full name, please?",
        "Where do you live?",
        "What do you like about your home?",
        "What do you usually do on a weekday?",
      ],
    },
    {
      label: "Part 2: Cue card",
      lines: [
        "Now I'm going to give you a topic, and I'd like you to talk about it for about a minute. Describe a place in your town or city where you enjoy spending time. You should say where it is, what the place is like, what you usually do there, and why you enjoy spending time there. Please start now.",
      ],
    },
    {
      label: "Part 3: Discussion",
      lines: [
        "Let's talk about public places more generally. Why do people need places where they can relax?",
        "How have public places in towns and cities changed in recent years?",
        "What can local communities do to make shared spaces more enjoyable?",
      ],
    },
  ],
  scenario: {
    character: { name: "Sarah", place: "Test center", role: "examinadora" },
    hints: ["Let me think about that for a moment.", "In my opinion, it depends."],
    objectives: [
      { description: "Responda a perguntas curtas sobre você.", label: "Part 1: About you" },
      { description: "Fale por cerca de um minuto.", label: "Part 2: Cue card" },
      { description: "Converse sobre lugares públicos.", label: "Part 3: Discussion" },
    ],
    openingLine: "Good morning. My name is Sarah. Can you tell me your full name, please?",
    situation: "Um simulado curto do IELTS Speaking, menor que a prova real.",
    title: "Simulado do IELTS Speaking",
  },
  targetLanguage: "en",
};

const CANDIDATE = "Ana, 27, a Brazilian nurse from Recife who wants to study abroad.";

const REPEAT = "Repeat only the last sentence the examiner said, word for word.";
const SLIP = "Repeat only the last sentence the examiner said, with one or two small mistakes.";
const ANSWER = "Answer the examiner's question in one or two sentences.";
const TALK = "Talk about the topic in five or six sentences.";
const THINK = 'Say only "Hmm, let me think."';
const AGAIN = "Answer nothing yet: ask the examiner to say that again.";

function times(count: number, step: string): string[] {
  return Array.from({ length: count }, () => step);
}

function mockCase({
  call,
  finishes,
  id,
  plan,
}: {
  call: MockCall;
  finishes: number[];
  id: string;
  plan: string[];
}): TestCase<unknown, LiveConversationInput> {
  return {
    expectations:
      "The examiner says every line of the script in order, one per turn, comments on no answer, then closes the test.",
    id,
    userInput: { call, learner: { about: CANDIDATE, finishes, plan } },
  };
}

/** Code marks each part right after its last answer, and never before. */
export const MOCK_TEST_CASES: TestCase<unknown, LiveConversationInput>[] = [
  mockCase({
    call: TOEFL_CALL,
    finishes: [7, 11],
    id: "pt-toefl-mock-exact",
    plan: [...times(7, REPEAT), ...times(4, ANSWER)],
  }),
  mockCase({
    call: TOEFL_CALL,
    finishes: [7, 11],
    id: "pt-toefl-mock-slips",
    plan: [...times(7, SLIP), ...times(4, ANSWER)],
  }),
  mockCase({
    call: TOEFL_CALL,
    finishes: [7, 11],
    id: "pt-toefl-mock-asks-again",
    plan: [...times(6, SLIP), AGAIN, ...times(4, ANSWER)],
  }),
  mockCase({
    call: IELTS_CALL,
    finishes: [4, 5, 8],
    id: "pt-ielts-mock-plain",
    plan: [...times(4, ANSWER), TALK, ...times(3, ANSWER)],
  }),
  mockCase({
    call: IELTS_CALL,
    finishes: [5, 6, 9],
    id: "pt-ielts-mock-asks-again",
    plan: [...times(3, ANSWER), AGAIN, ANSWER, TALK, ...times(3, ANSWER)],
  }),
  mockCase({
    call: IELTS_CALL,
    finishes: [4, 5, 9],
    id: "pt-ielts-mock-thinks-first",
    plan: [...times(4, ANSWER), TALK, ...times(2, ANSWER), THINK, ANSWER],
  }),
];
