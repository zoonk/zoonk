import { en } from "../../../_utils/localize";
import { type SeedLesson } from "../../types";

export const pleaseAndThankYouLesson: SeedLesson = {
  canDo: en("Say please, thank you and sorry"),
  description: en("Accept help, say thank you, and apologize to a new neighbor."),
  key: "hello-and-thanks",
  minutes: 4,
  sentences: [
    {
      distractors: ["Добар", "дан", "Ја"],
      explanation: en("Say this if you accidentally bump into Marko."),
      sentence: "Извините, Марко",
      translation: en("Sorry, Marko"),
      translationDistractors: [en("Yes"), en("please"), en("Thank")],
    },
    {
      distractors: ["Хвала", "Вам", "Добар"],
      explanation: en("Use this to accept Marko’s offer of help."),
      sentence: "Да, молим Вас, Марко",
      translation: en("Yes, please, Marko"),
      translationDistractors: [en("Sorry")],
    },
    {
      distractors: ["молим", "Вас", "Добар"],
      explanation: en("Say this after Marko helps you and it’s time to part."),
      sentence: "Хвала Вам. Довиђења, Марко",
      translation: en("Thank you. Goodbye, Marko"),
      translationDistractors: [en("Yes"), en("please"), en("Sorry")],
    },
    {
      distractors: ["Извините", "Да", "молим"],
      explanation: en("Use this to thank someone who has helped you."),
      sentence: "Хвала Вам",
      translation: en("Thank you"),
      translationDistractors: [],
    },
    {
      distractors: ["Извините", "Добар", "Ја"],
      explanation: en("Use this when you’d like to accept an offer."),
      sentence: "Да, молим Вас",
      translation: en("Yes, please"),
      translationDistractors: [],
    },
    {
      distractors: ["Да", "молим", "Вас"],
      explanation: en("Thank Marko as he holds the door."),
      sentence: "Хвала Вам, Марко",
      translation: en("Thank you, Marko"),
      translationDistractors: [],
    },
  ],
  skills: ["thanks"],
  steps: [
    { content: {}, kind: "vocabulary", word: "Извините" },
    { content: {}, kind: "reading", sentence: "Извините, Марко" },
    { content: {}, kind: "vocabulary", word: "Да, молим Вас" },
    { content: {}, kind: "listening", sentence: "Да, молим Вас, Марко" },
    { content: {}, kind: "vocabulary", word: "Хвала Вам" },
    {
      content: {
        cue: "Thank your neighbor for holding the door.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Izvolite, pridržaću Vam vrata.",
            speaker: "them",
            text: "Изволите, придржаћу Вам врата.",
            translation: "Here, I’ll hold the door for you.",
          },
        ],
      },
      kind: "reply",
      sentence: "Хвала Вам",
    },
    {
      content: {
        text: "1. Accept an offer of help `Да, молим Вас, Марко`: Yes, please, Marko\n2. Thank someone for helping `Хвала Вам, Марко`: Thank you, Marko",
        tip: {
          language: "sr",
          steps: [
            {
              parts: [{ mark: true, text: "Да, молим Вас" }, { text: ", Марко" }],
              romanization: "Da, molim Vas, Marko",
              text: "Accept an offer of help",
              translation: "Yes, please, Marko",
            },
            {
              parts: [{ mark: true, text: "Хвала Вам" }, { text: ", Марко" }],
              romanization: "Hvala Vam, Marko",
              text: "Thank someone for helping",
              translation: "Thank you, Marko",
            },
          ],
        },
        title: "Accepting help and saying thanks",
      },
      kind: "explanation",
    },
    {
      content: {
        options: [
          {
            feedback: "Извините is what you can say to apologize after a bump.",
            id: "0",
            isCorrect: true,
            romanization: "Izvinite",
            text: "Извините",
          },
          {
            feedback: "Извините is what you can say to apologize after a bump.",
            id: "1",
            isCorrect: false,
            romanization: "Da molim Vas",
            text: "Да, молим Вас",
          },
          {
            feedback: "Извините is what you can say to apologize after a bump.",
            id: "2",
            isCorrect: false,
            romanization: "Hvala Vam",
            text: "Хвала Вам",
          },
          {
            feedback: "Извините is what you can say to apologize after a bump.",
            id: "3",
            isCorrect: false,
            text: "Добар дан",
          },
        ],
        question: "You accidentally bump into your new neighbor. What do you say?",
      },
      kind: "multipleChoice",
    },
    { content: {}, kind: "reading", sentence: "Хвала Вам. Довиђења, Марко" },
    {
      content: {
        inView: false,
        language: "sr",
        prompt: "Sorry, Marko",
        romanization: "Izvinite, Marko",
        targetText: "Извините, Марко",
        translation: "Sorry, Marko",
      },
      kind: "spokenAnswer",
      sentence: "Извините, Марко",
    },
    { content: {}, kind: "reading", sentence: "Да, молим Вас, Марко" },
    {
      content: {
        cue: "Accept your neighbor’s offer.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Ništa strašno. Da Vam pridržim vrata?",
            speaker: "them",
            text: "Ништа страшно. Да Вам придржим врата?",
            translation: "It’s no problem. Shall I hold the door for you?",
          },
        ],
      },
      kind: "reply",
      sentence: "Да, молим Вас",
    },
    {
      content: {
        cue: "Thank Marko for his help.",
        partner: "Your new neighbor",
        thread: [
          {
            romanization: "Ništa strašno. Da Vam pridržim vrata?",
            speaker: "them",
            text: "Ништа страшно. Да Вам придржим врата?",
            translation: "It’s no problem. Shall I hold the door for you?",
          },
          {
            romanization: "Da, molim Vas",
            speaker: "you",
            text: "Да, молим Вас",
            translation: "Yes, please",
          },
          {
            romanization: "Izvolite. Moram da idem, stigli su radnici.",
            speaker: "them",
            text: "Изволите. Морам да идем, стигли су радници.",
            translation: "There you go. I have to go; the movers have arrived.",
          },
        ],
      },
      kind: "reply",
      sentence: "Хвала Вам, Марко",
    },
    {
      content: {
        inView: false,
        language: "sr",
        prompt: "Yes, please, Marko",
        romanization: "Da, molim Vas, Marko",
        targetText: "Да, молим Вас, Марко",
        translation: "Yes, please, Marko",
      },
      kind: "spokenAnswer",
      sentence: "Да, молим Вас, Марко",
    },
    {
      content: {
        acceptedAnswers: ["Извините, Марко."],
        basis: null,
        keyPoints: ["Apologize to Marko."],
        question: "Sorry, Marko",
        sampleAnswer: "Извините, Марко.",
      },
      kind: "typedAnswer",
    },
    {
      content: {
        inView: false,
        language: "sr",
        prompt: "Thank you. Goodbye, Marko",
        romanization: "Hvala Vam. Doviđenja, Marko",
        targetText: "Хвала Вам. Довиђења, Марко",
        translation: "Thank you. Goodbye, Marko",
      },
      kind: "spokenAnswer",
      sentence: "Хвала Вам. Довиђења, Марко",
    },
  ],
  title: en("Please and thank you"),
  words: [
    {
      distractors: ["Да, молим Вас", "Хвала Вам", "Добар дан"],
      translation: en("Sorry"),
      word: "Извините",
    },
    {
      distractors: ["Хвала Вам", "Извините", "Добар дан"],
      translation: en("Yes, please"),
      word: "Да, молим Вас",
    },
    {
      distractors: ["Извините", "Да, молим Вас", "Добар дан"],
      translation: en("Thank you"),
      word: "Хвала Вам",
    },
  ],
};
