import { en } from "../../_utils/localize";
import { outlineLesson, skill } from "../content";
import { serbianCovers } from "../covers/serbian-covers";
import { type SeedChapter, type SeedCourse } from "../types";
import { askANameLesson } from "./lessons/ask-a-name";
import { didntUnderstandLesson } from "./lessons/didnt-understand";
import { pleaseAndThankYouLesson } from "./lessons/hello-and-thanks";
import { introduceYourselfLesson } from "./lessons/introduce-yourself";
import { meetingSomeoneNewLesson } from "./lessons/meeting-someone-new";
import { serbianSentences, serbianWords } from "./serbian-vocabulary";

function lesson(key: string, title: string, description: string, skills: string[]) {
  return outlineLesson(key, { description: en(description), title: en(title) }, skills, 5);
}

/**
 * Written in Cyrillic, as Serbian lessons are stored; a learner who reads Latin gets it converted.
 * The course is for English speakers, so only the English text is stored.
 */
const serbianUnits: SeedChapter[] = [
  {
    description: en("A first meeting with a new neighbor, from hello to goodbye."),
    key: "first-words",
    lessons: [
      introduceYourselfLesson,
      askANameLesson,
      pleaseAndThankYouLesson,
      didntUnderstandLesson,
      meetingSomeoneNewLesson,
    ],
    level: "beginner",
    objectives: [
      en("I can greet someone and say my name"),
      en("I can ask someone's name and how they are"),
      en("I can thank someone and say I didn't follow"),
    ],
    title: en("Meet someone for the first time"),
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
  sentences: serbianSentences,
  skills: [
    skill("greetings", "beginner", {
      description: en("Say Добар дан and ask how someone is."),
      name: en("Greet people"),
    }),
    skill("thanks", "beginner", {
      description: en("Хвала, and how to answer it."),
      name: en("Thank people"),
    }),
    skill("introductions", "beginner", {
      description: en("Say your name and ask someone else's."),
      name: en("Introduce yourself"),
    }),
    skill("not-following", "beginner", {
      description: en("Say you didn't understand and ask to hear it again, slower."),
      name: en("Say you didn't follow"),
    }),
    skill("directions", "beginner", {
      description: en("Ask where a place is and follow the answer."),
      name: en("Ask for directions"),
    }),
  ],
  slug: en("serbian-en"),
  targetLanguage: "sr",
  title: en("Serbian"),
  words: serbianWords,
};
