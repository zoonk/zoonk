import { en } from "../../../_utils/localize";
import { type SeedLesson } from "../../types";

export const introduceYourselfLesson: SeedLesson = {
  canDo: en("Say hello, say your name and say goodbye"),
  description: en("Greet a new neighbor, introduce yourself, and say goodbye."),
  key: "introduce-yourself",
  minutes: 4,
  sentences: [
    {
      distractors: [],
      explanation: en("Use this greeting when you meet someone during the day."),
      sentence: "Добар дан",
      translation: en("Good afternoon"),
      translationDistractors: [en("I'm"), en("Ana"), en("Marko")],
    },
    {
      distractors: ["дан", "Довиђења", "Добар"],
      explanation: en("Put your name after “Ја сам” to introduce yourself."),
      sentence: "Ја сам Ана",
      translation: en("I'm Ana"),
      translationDistractors: [en("afternoon"), en("Good")],
    },
    {
      distractors: ["Довиђења"],
      explanation: en("You can introduce yourself right after your greeting."),
      sentence: "Добар дан, ја сам Ана",
      translation: en("Good afternoon, I'm Ana"),
      translationDistractors: [en("Marko")],
    },
    {
      distractors: ["Добар", "дан", "Ја"],
      explanation: en("Use this farewell when someone is leaving."),
      sentence: "Довиђења, Марко",
      translation: en("Goodbye, Marko"),
      translationDistractors: [],
    },
  ],
  skills: ["introductions"],
  steps: [
    { content: {}, kind: "vocabulary", word: "Добар дан" },
    { content: {}, kind: "reading", sentence: "Добар дан" },
    { content: {}, kind: "vocabulary", word: "Ја сам" },
    { content: {}, kind: "listening", sentence: "Ја сам Ана" },
    { content: {}, kind: "vocabulary", word: "Довиђења" },
    {
      content: {
        cue: "Say goodbye to Marko as he leaves.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Moram da raspakujem stvari. Doviđenja, Ana.",
            speaker: "them",
            text: "Морам да распакујем ствари. Довиђења, Ана.",
            translation: "I have to unpack my things. Goodbye, Ana.",
          },
        ],
      },
      kind: "reply",
      sentence: "Довиђења, Марко",
    },
    {
      content: {
        text: "1. Greet someone during the day `Добар дан`: Good afternoon\n2. Say goodbye when someone leaves `Довиђења, Марко`: Goodbye, Marko",
        tip: {
          language: "sr",
          steps: [
            {
              parts: [{ text: "Добар дан" }],
              romanization: "Dobar dan",
              text: "Greet someone during the day",
              translation: "Good afternoon",
            },
            {
              parts: [{ mark: true, text: "Довиђења" }, { text: ", Марко" }],
              romanization: "Doviđenja, Marko",
              text: "Say goodbye when someone leaves",
              translation: "Goodbye, Marko",
            },
          ],
        },
        title: "Arriving and leaving",
      },
      kind: "explanation",
    },
    {
      content: {
        options: [
          {
            feedback: "“Довиђења” is a goodbye you can use when your neighbor leaves.",
            id: "0",
            isCorrect: true,
            romanization: "Doviđenja",
            text: "Довиђења",
          },
          {
            feedback: "“Довиђења” is a goodbye you can use when your neighbor leaves.",
            id: "1",
            isCorrect: false,
            romanization: "Dobar dan",
            text: "Добар дан",
          },
          {
            feedback: "“Довиђења” is a goodbye you can use when your neighbor leaves.",
            id: "2",
            isCorrect: false,
            romanization: "Ja sam",
            text: "Ја сам",
          },
        ],
        question: "Your new neighbor is leaving after your conversation. What do you say?",
      },
      kind: "multipleChoice",
    },
    {
      content: {
        cue: "You're Ana. Greet him and introduce yourself.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan, ja sam Marko.",
            speaker: "them",
            text: "Добар дан, ја сам Марко.",
            translation: "Good afternoon, I'm Marko.",
          },
        ],
      },
      kind: "reply",
      sentence: "Добар дан, ја сам Ана",
    },
    {
      content: {
        cue: "Say goodbye to Marko as he leaves.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan, ja sam Marko.",
            speaker: "them",
            text: "Добар дан, ја сам Марко.",
            translation: "Good afternoon, I'm Marko.",
          },
          {
            romanization: "Dobar dan, ja sam Ana",
            speaker: "you",
            text: "Добар дан, ја сам Ана",
            translation: "Good afternoon, I'm Ana",
          },
          {
            romanization: "Drago mi je, Ana. Moram da idem, stigli su radnici za selidbu.",
            speaker: "them",
            text: "Драго ми је, Ана. Морам да идем, стигли су радници за селидбу.",
            translation: "Nice to meet you, Ana. I have to go; the movers are here.",
          },
        ],
      },
      kind: "reply",
      sentence: "Довиђења, Марко",
    },
    { content: {}, kind: "reading", sentence: "Ја сам Ана" },
    {
      content: {
        inView: true,
        language: "sr",
        prompt: "Good afternoon",
        romanization: "Dobar dan",
        targetText: "Добар дан",
        translation: "Good afternoon",
      },
      kind: "spokenAnswer",
      sentence: "Добар дан",
    },
    { content: {}, kind: "reading", sentence: "Довиђења, Марко" },
    {
      content: {
        inView: true,
        language: "sr",
        prompt: "Good afternoon, I'm Ana",
        romanization: "Dobar dan, ja sam Ana",
        targetText: "Добар дан, ја сам Ана",
        translation: "Good afternoon, I'm Ana",
      },
      kind: "spokenAnswer",
      sentence: "Добар дан, ја сам Ана",
    },
  ],
  title: en("Hi, I'm…"),
  words: [
    { distractors: ["Ја сам", "Довиђења"], translation: en("Good afternoon"), word: "Добар дан" },
    { distractors: ["Довиђења", "Добар дан"], translation: en("I'm"), word: "Ја сам" },
    { distractors: ["Добар дан", "Ја сам"], translation: en("Goodbye"), word: "Довиђења" },
  ],
};
