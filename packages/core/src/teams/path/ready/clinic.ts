import { type ReadyPath, learn, meet, practice, say, todo } from "./ready-path";

export const clinic = {
  id: "clinic",
  words: {
    en: {
      things: [
        meet("Say hello", { day: 0, who: "lead" }),
        todo("Badge, uniform, logins", { day: 0, who: "lead" }),
        todo("A walk around the clinic", { at: "08:00", day: 1, who: "buddy" }),
        learn({ at: "09:00", day: 1 }),
        meet("Lunch together", { at: "12:00", day: 1, who: "buddy" }),
        todo("Watch the front desk", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Book three visits with somebody beside you", { day: 3, who: "buddy" }),
        practice({ day: 4 }),
        meet("Talk about the week", { day: 5, who: "lead" }),
        learn({ day: 8 }),
        practice({ day: 11 }),
        learn({ day: 15 }),
        meet("Talk about the month", { day: 20, who: "lead" }),
        say("Ready for the front desk alone?", { day: 20 }),
      ],
      title: "First month at a clinic",
    },
    pt: {
      things: [
        meet("Dar um oi", { day: 0, who: "lead" }),
        todo("Crachá, uniforme, senhas", { day: 0, who: "lead" }),
        todo("Uma volta pela clínica", { at: "08:00", day: 1, who: "buddy" }),
        learn({ at: "09:00", day: 1 }),
        meet("Almoçar juntos", { at: "12:00", day: 1, who: "buddy" }),
        todo("Acompanhar a recepção", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Marcar três consultas com alguém do lado", { day: 3, who: "buddy" }),
        practice({ day: 4 }),
        meet("Conversar sobre a semana", { day: 5, who: "lead" }),
        learn({ day: 8 }),
        practice({ day: 11 }),
        learn({ day: 15 }),
        meet("Conversar sobre o mês", { day: 20, who: "lead" }),
        say("Já pode ficar na recepção?", { day: 20 }),
      ],
      title: "Primeiro mês na clínica",
    },
  },
} as const satisfies ReadyPath;
