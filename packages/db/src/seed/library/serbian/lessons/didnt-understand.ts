import { en } from "../../../_utils/localize";
import { type SeedLesson } from "../../types";

export const didntUnderstandLesson: SeedLesson = {
  canDo: en("Say you don't understand and ask someone to repeat more slowly"),
  description: en("Say you didn't understand and ask someone to repeat more slowly."),
  key: "didnt-understand",
  minutes: 4,
  sentences: [
    {
      distractors: ["Добар", "дан", "Ја"],
      explanation: en("Say this when you didn't follow what someone said."),
      sentence: "Нисам разумела",
      translation: en("I didn't understand"),
      translationDistractors: [en("Please"), en("repeat"), en("more")],
    },
    {
      distractors: ["разумела", "Поновите", "спорије"],
      explanation: en("You can thank Marko after he helps you."),
      sentence: "Хвала Вам, Марко",
      translation: en("Thank you, Marko"),
      translationDistractors: [en("didn't"), en("understand"), en("I")],
    },
    {
      distractors: ["Поновите", "спорије", "молим"],
      explanation: en("Start with “Извините” before saying you didn't understand."),
      sentence: "Извините, нисам разумела",
      translation: en("Sorry, I didn't understand"),
      translationDistractors: [en("Please"), en("repeat"), en("more")],
    },
    {
      distractors: ["разумела", "Добар", "дан"],
      explanation: en("Use this request when you need to hear the words at a slower pace."),
      sentence: "Поновите спорије, молим Вас",
      translation: en("Please repeat more slowly"),
      translationDistractors: [],
    },
    {
      distractors: ["спорије", "молим", "Вас"],
      explanation: en("You can say sorry before explaining that you didn't catch his words."),
      sentence: "Извините, Марко. Нисам разумела",
      translation: en("Sorry, Marko. I didn't understand"),
      translationDistractors: [],
    },
    {
      distractors: ["разумела", "Поновите", "спорије"],
      explanation: en("Use this to give your first name."),
      sentence: "Ја сам Ана",
      translation: en("I'm Ana"),
      translationDistractors: [],
    },
  ],
  skills: ["not-following"],
  steps: [
    { content: {}, kind: "vocabulary", word: "Нисам разумела" },
    { content: {}, kind: "reading", sentence: "Нисам разумела" },
    { content: {}, kind: "vocabulary", word: "Поновите спорије, молим Вас" },
    {
      content: {
        cue: "Ask him to repeat it more slowly.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Želite da ponovim?",
            speaker: "them",
            text: "Желите да поновим?",
            translation: "Would you like me to repeat that?",
          },
        ],
      },
      kind: "reply",
      sentence: "Поновите спорије, молим Вас",
    },
    {
      content: {
        text: "1. First, say you didn't understand. `Извините, нисам разумела`: Sorry, I didn't understand\n2. Ask to hear it more slowly. `Поновите спорије, молим Вас`: Please repeat more slowly",
        tip: {
          language: "sr",
          steps: [
            {
              parts: [{ text: "Извините, " }, { mark: true, text: "нисам разумела" }],
              romanization: "Izvinite, nisam razumela",
              text: "First, say you didn't understand.",
              translation: "Sorry, I didn't understand",
            },
            {
              parts: [{ text: "Поновите спорије, молим Вас" }],
              romanization: "Ponovite sporije, molim Vas",
              text: "Ask to hear it more slowly.",
              translation: "Please repeat more slowly",
            },
          ],
        },
        title: "When you didn't catch something",
      },
      kind: "explanation",
    },
    {
      content: {
        options: [
          {
            feedback: "“Нисам разумела” tells him you didn't understand.",
            id: "0",
            isCorrect: true,
            romanization: "Nisam razumela",
            text: "Нисам разумела",
          },
          {
            feedback: "“Нисам разумела” tells him you didn't understand.",
            id: "1",
            isCorrect: false,
            text: "Добар дан",
          },
          {
            feedback: "“Нисам разумела” tells him you didn't understand.",
            id: "2",
            isCorrect: false,
            romanization: "Ja sam",
            text: "Ја сам",
          },
          {
            feedback: "“Нисам разумела” tells him you didn't understand.",
            id: "3",
            isCorrect: false,
            text: "Довиђења",
          },
        ],
        question: "Your new neighbor says something you don't catch. What can you say?",
      },
      kind: "multipleChoice",
    },
    { content: {}, kind: "reading", sentence: "Хвала Вам, Марко" },
    { content: {}, kind: "listening", sentence: "Извините, нисам разумела" },
    { content: {}, kind: "reading", sentence: "Поновите спорије, молим Вас" },
    {
      content: {
        cue: "Apologize to Marko and say you didn't understand.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan. Kako se zovete?",
            speaker: "them",
            text: "Добар дан. Како се зовете?",
            translation: "Good afternoon. What's your name?",
          },
        ],
      },
      kind: "reply",
      sentence: "Извините, Марко. Нисам разумела",
    },
    {
      content: {
        cue: "You're Ana. Tell him your name.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan. Kako se zovete?",
            speaker: "them",
            text: "Добар дан. Како се зовете?",
            translation: "Good afternoon. What's your name?",
          },
          {
            romanization: "Izvinite, Marko. Nisam razumela",
            speaker: "you",
            text: "Извините, Марко. Нисам разумела",
            translation: "Sorry, Marko. I didn't understand",
          },
          {
            romanization: "Kako se zovete?",
            speaker: "them",
            text: "Како се зовете?",
            translation: "What's your name?",
          },
        ],
      },
      kind: "reply",
      sentence: "Ја сам Ана",
    },
    {
      content: {
        acceptedAnswers: ["Поновите спорије, молим Вас."],
        basis: null,
        keyPoints: ["Ask the other person to repeat more slowly.", "Include the polite request."],
        question: "Please repeat more slowly",
        sampleAnswer: "Поновите спорије, молим Вас.",
      },
      kind: "typedAnswer",
    },
    {
      content: {
        inView: false,
        language: "sr",
        prompt: "Sorry, I didn't understand",
        romanization: "Izvinite, nisam razumela",
        targetText: "Извините, нисам разумела",
        translation: "Sorry, I didn't understand",
      },
      kind: "spokenAnswer",
      sentence: "Извините, нисам разумела",
    },
  ],
  title: en("I didn't understand"),
  words: [
    {
      distractors: ["Поновите спорије, молим Вас", "Добар дан", "Ја сам"],
      note: en("A man says “Нисам разумео”."),
      translation: en("I didn't understand"),
      word: "Нисам разумела",
    },
    {
      distractors: ["Нисам разумела", "Добар дан", "Ја сам"],
      translation: en("Please repeat more slowly"),
      word: "Поновите спорије, молим Вас",
    },
  ],
};
