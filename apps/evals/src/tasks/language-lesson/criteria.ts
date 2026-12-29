import { type Criterion } from "@/lib/types";

export const CONVERSATION_CRITERION = `Read the conversation in order as a learner on a phone. The other person opens, reacts to each reply and brings one small development to a concrete outcome the learner closes. The learner practices the lesson in their own role without invented personal facts. Each short cue asks for exactly the reply, gives no answer words away and names the intent in other words for same-language learners. Try each bank, including shorter answers. A natural second answer with different tiles, a reply copyable from the thread, or a distractor with no linguistic purpose fails. Each explanation teaches something true about that reply.`;

export const LANGUAGE_LESSON_CRITERIA: Criterion[] = [
  {
    expectations: `Every target-language word and sentence is grammatical, natural and in the requested variant (US English, Brazilian Portuguese or Mexican Spanish, including vocabulary like "departamento" and "renta" in Mexico). Every translation has exactly the meaning of the original. Tips, notes and explanations say only true things about both languages. A wrong translation, an ungrammatical sentence or a false rule teaches the learner a mistake; the wrong variant is a smaller cost (they'd sound out of place).`,
    id: "accuracy",
    label: "Accuracy",
  },
  {
    expectations: `The lesson is written for speakers of the learner's language: pronunciation tips name the sound those speakers get wrong and how to fix it, notes catch real false friends, sentence explanations compare with how the learner would say it, and respellings use only letters those speakers read naturally, with syllables and the stressed one in capitals. Respellings never add a sound the word doesn't have: for Brazilian readers, no vowel before an initial "r" or an "s" + consonant ("RÉNT", "SKUL", never "a-RÉNT" or "is-CUL") and none after a final consonant ("BIG", never "BI-gui"), since that teaches the very mistake Brazilians make; an English "r" is a single "r" with a tip on making it, never "rr", which reads as "h". A respelling that adds a syllable teaches the learner to say the word wrong. Generic tips that would fit any learner, invented problems and IPA symbols don't help this learner. Null tips and notes are right when there is nothing real to say.`,
    id: "pairAwareness",
    label: "Written for this language pair",
  },
  {
    expectations: `Words and sentences serve the lesson's exact situation and can-do, at the CEFR level given. A course's first five lessons (\`firstLesson\` 1 to 5) are for someone who has never met the language: a few phrases as people say them, met again on every screen, and nothing a newcomer couldn't do, yet they end able to do one small useful thing. A1 and A2 lessons have short everyday sentences whose words the lesson or its chapter showed first. B1 and B2 lessons teach collocations, never basics, and read a short text with a point. C1 and C2 lessons teach idiom, register and near-synonyms, and read a text for what it implies. Nothing already taught in the chapter is taught again.`,
    id: "situationAndLevel",
    label: "Situation and level",
  },
  {
    expectations: `Wrong options are clearly wrong where they're used and never appear in the answer next to them; at B1 and above they're also plausible for a learner. At A1 and A2 the app picks them itself from words the lesson showed (\`alsoRight\` lists what it left out), so judge only whether one is also right there. The tip names one real pattern the sentences use, and its examples and practice all test that pattern. Each practice blank has exactly one right answer. Writing answers are all correct and cover common right variants. Speaking prompts set up a real moment in the learner's language. Every lesson of a course up to B2 needs a conversation built on its own new words (score at most 7 without it), except for lessons about hearing or saying sounds; a chapter's last lesson (\`scene\`) teaches nothing new, plays the whole situation in two conversations and has no tip. ${CONVERSATION_CRITERION} Each new word is in at least three lines the learner builds, answers, says or writes, no two of them the same thought, and lines bring back the words of \`lastWords\`.`,
    id: "practiceDesign",
    label: "Practice design",
  },
  {
    expectations: `Text in the learner's language is natural, concise and correct in its variant. Target-language fields (words, sentences, templates, answers) contain no learner-language words; learner-language fields may quote target-language words in quotes or backticks when they talk about them, which is intended. Target sentences and their translations, which become word tiles, have no decorative final periods or exclamation marks, while questions keep their question marks; other fields use normal punctuation. Each word's \`use\` states one thing the learner can now say it for.`,
    id: "style",
    label: "Language and style",
  },
];
