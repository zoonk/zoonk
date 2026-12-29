import { en } from "../../_utils/localize";
import { outlineLesson, skill } from "../content";
import { serbianCovers } from "../covers/serbian-covers";
import { type SeedChapter, type SeedCourse, type SeedLesson } from "../types";

/**
 * Written in Cyrillic, as Serbian lessons are stored; a learner who reads Latin gets it converted.
 * The course is for English speakers, so only the English text is stored.
 */
const helloAndThanksLesson: SeedLesson = {
  canDo: en("You'll greet people and thank them in Serbian."),
  description: en("Hello, good afternoon and thank you: the words you'll say on your first day."),
  key: "hello-and-thanks",
  minutes: 5,
  sentences: [
    {
      distractors: ["ноћ", "добро"],
      explanation: en("Добар дан is the everyday greeting from late morning until evening."),
      sentence: "Добар дан, како сте?",
      translation: en("Good afternoon, how are you?"),
      translationDistractors: [en("night"), en("goodbye")],
    },
  ],
  skills: ["greetings", "thanks"],
  steps: [
    {
      content: {
        text: en(
          "**Здраво** is the hello you say to friends and family. To someone you don't know, or someone older, say **Добар дан**: good afternoon.",
        ),
        title: en("Здраво means hello"),
      },
      kind: "explanation",
    },
    { content: {}, kind: "vocabulary", word: "здраво" },
    { content: {}, kind: "vocabulary", skill: "thanks", word: "хвала" },
    { content: {}, kind: "translation", skill: "thanks", word: "хвала" },
    { content: {}, kind: "reading", sentence: "Добар дан, како сте?" },
    {
      content: {
        answers: ["Хвала"],
        distractors: ["Здраво"],
        feedback: en("Хвала is thank you: “Thanks, I'm fine.”"),
        question: en("Fill in the blank"),
        romanizations: {
          Здраво: "Zdravo",
          Хвала: "Hvala",
          "Хвала, добро сам.": "Hvala, dobro sam.",
        },
        template: "[BLANK], добро сам.",
      },
      kind: "fillBlank",
      skill: "thanks",
    },
  ],
  title: en("Hello and thank you"),
  words: [
    { distractors: ["хвала", "дан"], translation: en("hello"), word: "здраво" },
    { distractors: ["здраво", "дан"], translation: en("thank you"), word: "хвала" },
  ],
};

function lesson(key: string, title: string, description: string, skills: string[]) {
  return outlineLesson(key, { description: en(description), title: en(title) }, skills, 5);
}

const serbianUnits: SeedChapter[] = [
  {
    description: en("Greetings, thanks and how to say who you are."),
    key: "first-words",
    lessons: [
      helloAndThanksLesson,
      lesson("introduce-yourself", "Introduce yourself", "Your name and where you're from.", [
        "introductions",
      ]),
    ],
    level: "beginner",
    objectives: [en("I can greet people and thank them"), en("I can say who I am")],
    title: en("First words"),
  },
  {
    description: en("Asking for the way, the bus and the price of a ticket."),
    key: "getting-around",
    lessons: [
      lesson("where-is-it", "Where is it?", "Asking where something is and following the answer.", [
        "directions",
      ]),
    ],
    level: "beginner",
    objectives: [en("I can ask where a place is")],
    title: en("Getting around"),
  },
];

export const serbianCourse: SeedCourse = {
  category: "languages",
  chapters: serbianUnits,
  covers: serbianCovers,
  description: en(
    "Serbian for everyday life, from the first hello to finding your way in Belgrade.",
  ),
  format: "language",
  items: [],
  key: "serbian",
  languages: ["en"],
  sentences: [{ romanization: "Dobar dan, kako ste?", text: "Добар дан, како сте?" }],
  skills: [
    skill("greetings", "beginner", {
      description: en("Здраво with friends, Добар дан with everyone else."),
      name: en("Greet people"),
    }),
    skill("thanks", "beginner", {
      description: en("Хвала, and how to answer it."),
      name: en("Thank people"),
    }),
    skill("introductions", "beginner", {
      description: en("Say your name and where you're from."),
      name: en("Introduce yourself"),
    }),
    skill("directions", "beginner", {
      description: en("Ask where a place is and follow the answer."),
      name: en("Ask for directions"),
    }),
  ],
  slug: en("serbian-en"),
  targetLanguage: "sr",
  title: en("Serbian"),
  words: [
    { pronunciation: en("ZDRAH-vo"), romanization: "zdravo", text: "здраво" },
    { pronunciation: en("HVAH-lah"), romanization: "hvala", text: "хвала" },
  ],
};
