import { type SeedLanguageHistory } from "../types";

const neighborCall = {
  character: { name: "Marko", place: "your building", role: "new neighbor" },
  characterBrief:
    "You are Marko, who just moved in next door. Greet the learner, ask their name and how they are, and say goodbye. Use short, polite, slow sentences in Serbian.",
  hints: ["Добар дан. Ја сам Нина.", "Добро, хвала. А Ви?", "Поновите спорије, молим Вас."],
  openingLine: "Добар дан! Ја сам Марко. Како се зовете?",
  situation: "You meet your new neighbor on the stairs and introduce yourself.",
  title: "Meet your neighbor",
};

export const ninaLanguageHistory: SeedLanguageHistory = {
  conversations: [],
  levels: [],
  pattern: null,
  scenarios: [
    { chapter: "first-words", content: neighborCall, level: "A1" },
    { chapter: "first-words", content: neighborCall, level: "A2" },
  ],
  schedulesWords: true,
  words: [
    { day: -4, text: "Добар дан" },
    { day: -4, text: "Ја сам" },
    { day: -4, text: "Довиђења" },
    { day: -3, text: "Како сте?" },
    { day: -3, text: "Добро, хвала. А Ви?" },
    { day: -3, text: "Како се зовете?" },
    { day: -2, text: "Извините" },
    { day: -2, text: "Да, молим Вас" },
    { day: -2, text: "Хвала Вам" },
    { day: -1, text: "Нисам разумела" },
    { day: -1, text: "Поновите спорије, молим Вас" },
  ],
};
