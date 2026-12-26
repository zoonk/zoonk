import { type ReadyPath, learn, meet, todo } from "./ready-path";

export const office = {
  id: "office",
  words: {
    en: {
      things: [
        meet("Say hello", { day: 0, who: "lead" }),
        todo("Laptop, badge, logins", { day: 0, who: "lead" }),
        meet("What we do and who does what", { at: "09:30", day: 1, who: "lead" }),
        learn({ at: "11:00", day: 1 }),
        meet("Lunch together", { at: "12:30", day: 1, who: "buddy" }),
        todo("Open each tool once", { day: 2 }),
        meet("Sit in on a meeting", { day: 3, who: "buddy" }),
        learn({ day: 4 }),
        meet("Talk about the week", { day: 5, who: "lead" }),
        todo("A first small task, start to end", { day: 6, who: "lead" }),
        learn({ day: 9 }),
        meet("Talk about what’s confusing", { day: 10, who: "buddy" }),
        todo("Show something you made", { day: 15, who: "lead" }),
        meet("Talk about the month", { day: 20, who: "lead" }),
      ],
      title: "First month at the office",
    },
    pt: {
      things: [
        meet("Dar um oi", { day: 0, who: "lead" }),
        todo("Computador, crachá, senhas", { day: 0, who: "lead" }),
        meet("O que a gente faz e quem faz o quê", { at: "09:30", day: 1, who: "lead" }),
        learn({ at: "11:00", day: 1 }),
        meet("Almoçar juntos", { at: "12:30", day: 1, who: "buddy" }),
        todo("Abrir cada sistema uma vez", { day: 2 }),
        meet("Assistir a uma reunião", { day: 3, who: "buddy" }),
        learn({ day: 4 }),
        meet("Conversar sobre a semana", { day: 5, who: "lead" }),
        todo("Uma primeira tarefa pequena, do começo ao fim", { day: 6, who: "lead" }),
        learn({ day: 9 }),
        meet("Conversar sobre o que ainda confunde", { day: 10, who: "buddy" }),
        todo("Mostrar algo que você fez", { day: 15, who: "lead" }),
        meet("Conversar sobre o mês", { day: 20, who: "lead" }),
      ],
      title: "Primeiro mês no escritório",
    },
  },
} as const satisfies ReadyPath;
