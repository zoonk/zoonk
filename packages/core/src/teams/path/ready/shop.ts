import { type ReadyPath, learn, meet, practice, say, todo } from "./ready-path";

export const shop = {
  id: "shop",
  words: {
    en: {
      things: [
        meet("Say hello", { day: 0, who: "lead" }),
        todo("Uniform, badge, till login", { day: 0, who: "lead" }),
        todo("A walk around the shop", { at: "09:30", day: 1, who: "buddy" }),
        learn({ at: "10:00", day: 1 }),
        meet("Coffee together", { at: "11:00", day: 1, who: "buddy" }),
        todo("Watch three sales", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Use the till with somebody beside you", { day: 3, who: "buddy" }),
        practice({ day: 4 }),
        meet("Talk about the week", { day: 5, who: "lead" }),
        learn({ day: 8 }),
        todo("Open the shop", { day: 10, who: "lead" }),
        practice({ day: 13 }),
        todo("Close the shop", { day: 15, who: "lead" }),
        meet("Talk about the month", { day: 20, who: "lead" }),
        say("Ready for a shift alone?", { day: 20 }),
      ],
      title: "First month at a shop",
    },
    pt: {
      things: [
        meet("Dar um oi", { day: 0, who: "lead" }),
        todo("Uniforme, crachá, senha do caixa", { day: 0, who: "lead" }),
        todo("Uma volta pela loja", { at: "09:30", day: 1, who: "buddy" }),
        learn({ at: "10:00", day: 1 }),
        meet("Um café juntos", { at: "11:00", day: 1, who: "buddy" }),
        todo("Ver três vendas", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Usar o caixa com alguém do lado", { day: 3, who: "buddy" }),
        practice({ day: 4 }),
        meet("Conversar sobre a semana", { day: 5, who: "lead" }),
        learn({ day: 8 }),
        todo("Abrir a loja", { day: 10, who: "lead" }),
        practice({ day: 13 }),
        todo("Fechar a loja", { day: 15, who: "lead" }),
        meet("Conversar sobre o mês", { day: 20, who: "lead" }),
        say("Já pode ficar um turno sem ajuda?", { day: 20 }),
      ],
      title: "Primeiro mês na loja",
    },
  },
} as const satisfies ReadyPath;
