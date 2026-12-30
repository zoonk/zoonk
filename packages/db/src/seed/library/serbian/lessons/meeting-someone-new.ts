import { en } from "../../../_utils/localize";
import { type SeedLesson } from "../../types";

export const meetingSomeoneNewLesson: SeedLesson = {
  canDo: en(
    "Meet someone from start to finish: greet them, give your name, ask how they are, sort out a misunderstanding and say goodbye",
  ),
  description: en("Meet a new neighbor and ask for a question to be repeated."),
  key: "meeting-someone-new",
  minutes: 4,
  sentences: [
    {
      distractors: ["Ја", "сам", "Довиђења"],
      explanation: en("Use this greeting when you meet someone during the day."),
      sentence: "Добар дан",
      translation: en("Good afternoon"),
      translationDistractors: [en("What's"), en("your"), en("name")],
    },
    {
      distractors: ["дан", "Ја", "сам"],
      explanation: en("Use this when you part from Marko."),
      sentence: "Довиђења, Марко",
      translation: en("Goodbye, Marko"),
      translationDistractors: [en("afternoon"), en("What's"), en("your")],
    },
    {
      distractors: ["Ја", "сам", "Довиђења"],
      explanation: en("Marko asks this quickly, so you miss it."),
      sentence: "Како се зовете?",
      translation: en("What's your name?"),
      translationDistractors: [en("Good"), en("afternoon"), en("Fine")],
    },
    {
      distractors: ["Ја", "сам", "Довиђења"],
      explanation: en("The last part returns the question to him."),
      sentence: "Добро, хвала. А Ви?",
      translation: en("Fine, thank you. And you?"),
      translationDistractors: [],
    },
    {
      distractors: ["Добар", "дан", "Ја"],
      explanation: en("Use this when you need someone to slow down."),
      sentence: "Поновите спорије, молим Вас",
      translation: en("Please repeat more slowly"),
      translationDistractors: [],
    },
    {
      distractors: ["дан", "Довиђења", "Како"],
      explanation: en("Use this to give your name."),
      sentence: "Ја сам Ана",
      translation: en("I'm Ana"),
      translationDistractors: [],
    },
  ],
  skills: ["introductions", "greetings", "thanks", "not-following"],
  steps: [
    { content: {}, kind: "listening", sentence: "Добар дан" },
    {
      content: {
        cue: "Greet him back.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan",
            speaker: "them",
            text: "Добар дан",
            translation: "Good afternoon",
          },
        ],
      },
      kind: "reply",
      sentence: "Добар дан",
    },
    {
      content: {
        cue: "Ask your neighbor what his name is.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan",
            speaker: "them",
            text: "Добар дан",
            translation: "Good afternoon",
          },
          {
            romanization: "Dobar dan",
            speaker: "you",
            text: "Добар дан",
            translation: "Good afternoon",
          },
          {
            romanization: "Izvinite, nisam se predstavio.",
            speaker: "them",
            text: "Извините, нисам се представио.",
            translation: "Sorry, I haven't introduced myself.",
          },
        ],
      },
      kind: "reply",
      sentence: "Како се зовете?",
    },
    {
      content: {
        cue: "Say you're fine, thank him, and ask back.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobar dan",
            speaker: "them",
            text: "Добар дан",
            translation: "Good afternoon",
          },
          {
            romanization: "Dobar dan",
            speaker: "you",
            text: "Добар дан",
            translation: "Good afternoon",
          },
          {
            romanization: "Izvinite, nisam se predstavio.",
            speaker: "them",
            text: "Извините, нисам се представио.",
            translation: "Sorry, I haven't introduced myself.",
          },
          {
            romanization: "Kako se zovete?",
            speaker: "you",
            text: "Како се зовете?",
            translation: "What's your name?",
          },
          {
            romanization: "Ja sam Marko. Kako ste?",
            speaker: "them",
            text: "Ја сам Марко. Како сте?",
            translation: "I'm Marko. How are you?",
          },
        ],
      },
      kind: "reply",
      sentence: "Добро, хвала. А Ви?",
    },
    { content: {}, kind: "reading", sentence: "Довиђења, Марко" },
    { content: {}, kind: "listening", sentence: "Како се зовете?" },
    {
      content: {
        cue: "Ask him to repeat more slowly, please.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobro, hvala. Kako se zovete?",
            speaker: "them",
            text: "Добро, хвала. Како се зовете?",
            translation: "Fine, thank you. What's your name?",
          },
        ],
      },
      kind: "reply",
      sentence: "Поновите спорије, молим Вас",
    },
    {
      content: {
        cue: "Tell him your name is Ana.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobro, hvala. Kako se zovete?",
            speaker: "them",
            text: "Добро, хвала. Како се зовете?",
            translation: "Fine, thank you. What's your name?",
          },
          {
            romanization: "Ponovite sporije, molim Vas",
            speaker: "you",
            text: "Поновите спорије, молим Вас",
            translation: "Please repeat more slowly",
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
        cue: "Say goodbye to Marko.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Dobro, hvala. Kako se zovete?",
            speaker: "them",
            text: "Добро, хвала. Како се зовете?",
            translation: "Fine, thank you. What's your name?",
          },
          {
            romanization: "Ponovite sporije, molim Vas",
            speaker: "you",
            text: "Поновите спорије, молим Вас",
            translation: "Please repeat more slowly",
          },
          {
            romanization: "Kako se zovete?",
            speaker: "them",
            text: "Како се зовете?",
            translation: "What's your name?",
          },
          {
            romanization: "Ja sam Ana",
            speaker: "you",
            text: "Ја сам Ана",
            translation: "I'm Ana",
          },
          {
            romanization: "Drago mi je, Ana. Moram da idem, stigli su radnici za selidbu.",
            speaker: "them",
            text: "Драго ми је, Ана. Морам да идем, стигли су радници за селидбу.",
            translation: "Nice to meet you, Ana. I have to go; the movers have arrived.",
          },
        ],
      },
      kind: "reply",
      sentence: "Довиђења, Марко",
    },
    {
      content: {
        inView: false,
        language: "sr",
        prompt: "Fine, thank you. And you?",
        romanization: "Dobro, hvala. A Vi?",
        targetText: "Добро, хвала. А Ви?",
        translation: "Fine, thank you. And you?",
      },
      kind: "spokenAnswer",
      sentence: "Добро, хвала. А Ви?",
    },
    {
      content: {
        acceptedAnswers: ["Поновите спорије, молим Вас."],
        basis: null,
        keyPoints: ["Ask the person to repeat more slowly.", "Include the request for please."],
        question: "Please repeat more slowly",
        sampleAnswer: "Поновите спорије, молим Вас.",
      },
      kind: "typedAnswer",
    },
    {
      content: {
        inView: false,
        language: "sr",
        prompt: "I'm Ana",
        romanization: "Ja sam Ana",
        targetText: "Ја сам Ана",
        translation: "I'm Ana",
      },
      kind: "spokenAnswer",
      sentence: "Ја сам Ана",
    },
  ],
  title: en("Meeting someone new"),
};
