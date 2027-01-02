import { type ReadyPath, learn, meet, practice, say, todo } from "./ready-path";

export const callCenter = {
  id: "call-center",
  words: {
    en: {
      things: [
        meet("Say hello", { day: 0, who: "lead" }),
        todo("Laptop, headset, logins", { day: 0, who: "lead" }),
        learn({ at: "10:00", day: 1 }),
        meet("Coffee together", { at: "11:00", day: 1, who: "buddy" }),
        todo("Listen to three calls", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Write the notes of two calls", { day: 3, who: "buddy" }),
        practice({ day: 4 }),
        meet("Talk about the week", { day: 5, who: "lead" }),
        learn({ day: 7 }),
        practice({ day: 9 }),
        todo("Take a call with somebody listening", { day: 11, who: "buddy" }),
        learn({ day: 13 }),
        practice({ day: 16 }),
        meet("Talk about the month", { day: 19, who: "lead" }),
        say("Ready for calls?", { day: 20 }),
      ],
      title: "First month answering customers",
    },
    pt: {
      things: [
        meet("Dar um oi", { day: 0, who: "lead" }),
        todo("Computador, fone, senhas", { day: 0, who: "lead" }),
        learn({ at: "10:00", day: 1 }),
        meet("Um café juntos", { at: "11:00", day: 1, who: "buddy" }),
        todo("Ouvir três ligações", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Anotar duas ligações", { day: 3, who: "buddy" }),
        practice({ day: 4 }),
        meet("Conversar sobre a semana", { day: 5, who: "lead" }),
        learn({ day: 7 }),
        practice({ day: 9 }),
        todo("Atender com alguém ouvindo", { day: 11, who: "buddy" }),
        learn({ day: 13 }),
        practice({ day: 16 }),
        meet("Conversar sobre o mês", { day: 19, who: "lead" }),
        say("Já pode atender?", { day: 20 }),
      ],
      title: "Primeiro mês atendendo clientes",
    },
  },
} as const satisfies ReadyPath;
