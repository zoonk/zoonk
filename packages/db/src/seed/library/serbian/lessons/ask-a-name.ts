import { en } from "../../../_utils/localize";
import { type SeedLesson } from "../../types";

export const askANameLesson: SeedLesson = {
  canDo: en("Ask someone's name, ask how they are and answer"),
  description: en("Ask someone their name and how they are, and answer those questions."),
  key: "ask-a-name",
  minutes: 4,
  sentences: [
    {
      distractors: ["Ја", "сам", "Довиђења"],
      explanation: en("Use this to ask your new neighbor how he is."),
      sentence: "Како сте?",
      translation: en("How are you?"),
      translationDistractors: [en("Fine"), en("thank"), en("And")],
    },
    {
      distractors: ["сте", "Добро", "хвала"],
      explanation: en("Use this greeting when you meet your neighbor during the day."),
      sentence: "Добар дан",
      translation: en("Good afternoon"),
      translationDistractors: [en("are"), en("you"), en("How")],
    },
    {
      distractors: ["Добро", "хвала", "А"],
      explanation: en("You can greet someone and then ask how they are."),
      sentence: "Добар дан. Како сте?",
      translation: en("Good afternoon. How are you?"),
      translationDistractors: [en("Fine"), en("thank"), en("And")],
    },
    {
      distractors: ["Како", "сте", "Добро"],
      explanation: en("You can answer with your first name."),
      sentence: "Ја сам Ана",
      translation: en("I'm Ana"),
      translationDistractors: [],
    },
    {
      distractors: ["сте", "Добро", "хвала"],
      explanation: en("Use this question to ask someone you've just met for their name."),
      sentence: "Како се зовете?",
      translation: en("What's your name?"),
      translationDistractors: [],
    },
    {
      distractors: ["сте", "Добар", "дан"],
      explanation: en("“А Ви?” returns the question without repeating it."),
      sentence: "Добро, хвала. А Ви?",
      translation: en("Fine, thank you. And you?"),
      translationDistractors: [],
    },
    {
      distractors: ["Добро", "хвала", "А"],
      explanation: en("Use this when you part from your neighbor."),
      sentence: "Довиђења, Марко",
      translation: en("Goodbye, Marko"),
      translationDistractors: [],
    },
  ],
  skills: ["greetings", "introductions"],
  steps: [
    { content: {}, kind: "vocabulary", word: "Како сте?" },
    { content: {}, kind: "reading", sentence: "Како сте?" },
    { content: {}, kind: "vocabulary", word: "Добро, хвала. А Ви?" },
    { content: {}, kind: "reading", sentence: "Добро, хвала. А Ви?" },
    { content: {}, kind: "vocabulary", word: "Како се зовете?" },
    { content: {}, kind: "reading", sentence: "Како се зовете?" },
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
    { content: {}, kind: "reading", sentence: "Добар дан. Како сте?" },
    {
      content: {
        text: "1. Ask how someone is doing `Како сте?`: How are you?\n2. Ask for someone's name `Како се зовете?`: What's your name?",
        tip: {
          language: "sr",
          steps: [
            {
              parts: [{ text: "Како сте?" }],
              romanization: "Kako ste?",
              text: "Ask how someone is doing",
              translation: "How are you?",
            },
            {
              parts: [{ text: "Како се зовете?" }],
              romanization: "Kako se zovete?",
              text: "Ask for someone's name",
              translation: "What's your name?",
            },
          ],
        },
        title: "Two questions for your neighbor",
      },
      kind: "explanation",
    },
    {
      content: {
        options: [
          {
            feedback: "“Како се зовете?” asks your neighbor to tell you his name.",
            id: "0",
            isCorrect: true,
            romanization: "Kako se zovete",
            text: "Како се зовете?",
          },
          {
            feedback: "“Како се зовете?” asks your neighbor to tell you his name.",
            id: "1",
            isCorrect: false,
            romanization: "Kako ste",
            text: "Како сте?",
          },
          {
            feedback: "“Како се зовете?” asks your neighbor to tell you his name.",
            id: "2",
            isCorrect: false,
            romanization: "Dobro hvala A Vi",
            text: "Добро, хвала. А Ви?",
          },
          {
            feedback: "“Како се зовете?” asks your neighbor to tell you his name.",
            id: "3",
            isCorrect: false,
            romanization: "Dobar dan",
            text: "Добар дан",
          },
        ],
        question: "Your new neighbor introduced himself, but you missed his name. What do you ask?",
      },
      kind: "multipleChoice",
    },
    {
      content: {
        cue: "You're Ana. Tell him your name.",
        partner: "Your new neighbor",
        thread: [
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
    { content: {}, kind: "reading", sentence: "Добар дан" },
    { content: {}, kind: "listening", sentence: "Добар дан. Како сте?" },
    {
      content: {
        cue: "Ask your neighbor what his name is.",
        partner: "Your new neighbor",
        thread: [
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
    {
      content: {
        cue: "Say goodbye to Marko.",
        partner: "Your new neighbor",
        thread: [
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
          {
            romanization: "Dobro, hvala. A Vi?",
            speaker: "you",
            text: "Добро, хвала. А Ви?",
            translation: "Fine, thank you. And you?",
          },
          {
            romanization: "Dobro, hvala. Moram da idem, stigli su radnici za selidbu.",
            speaker: "them",
            text: "Добро, хвала. Морам да идем, стигли су радници за селидбу.",
            translation: "Fine, thank you. I have to go; the movers have arrived.",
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
        prompt: "Good afternoon. How are you?",
        romanization: "Dobar dan. Kako ste?",
        targetText: "Добар дан. Како сте?",
        translation: "Good afternoon. How are you?",
      },
      kind: "spokenAnswer",
      sentence: "Добар дан. Како сте?",
    },
  ],
  title: en("What's your name?"),
  words: [
    {
      distractors: ["Добро, хвала. А Ви?", "Како се зовете?", "Добар дан"],
      translation: en("How are you?"),
      word: "Како сте?",
    },
    {
      distractors: ["Како се зовете?", "Како сте?", "Добар дан"],
      translation: en("Fine, thank you. And you?"),
      word: "Добро, хвала. А Ви?",
    },
    {
      distractors: ["Како сте?", "Добро, хвала. А Ви?", "Добар дан"],
      translation: en("What's your name?"),
      word: "Како се зовете?",
    },
  ],
};
