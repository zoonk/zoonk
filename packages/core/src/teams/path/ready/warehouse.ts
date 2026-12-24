import { type ReadyPath, learn, meet, say, todo } from "./ready-path";

export const warehouse = {
  id: "warehouse",
  words: {
    en: {
      things: [
        meet("Say hello", { day: 0, who: "lead" }),
        todo("Boots, vest, gloves, badge", { day: 0, who: "lead" }),
        todo("Exits, first aid, who to call", { at: "08:00", day: 1, who: "lead" }),
        learn({ at: "09:00", day: 1 }),
        meet("Lunch together", { at: "12:00", day: 1, who: "buddy" }),
        todo("Walk every aisle", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Pick five orders with somebody", { day: 3, who: "buddy" }),
        todo("Lift and stack with somebody watching", { day: 4, who: "buddy" }),
        meet("Talk about the week", { day: 5, who: "lead" }),
        learn({ day: 8 }),
        todo("Receive a delivery", { day: 10, who: "lead" }),
        learn({ day: 14 }),
        meet("Talk about the month", { day: 20, who: "lead" }),
        say("Ready to work an aisle alone?", { day: 20 }),
      ],
      title: "First month at the warehouse",
    },
    pt: {
      things: [
        meet("Dar um oi", { day: 0, who: "lead" }),
        todo("Botas, colete, luvas, crachá", { day: 0, who: "lead" }),
        todo("Saídas, primeiros socorros, quem chamar", { at: "08:00", day: 1, who: "lead" }),
        learn({ at: "09:00", day: 1 }),
        meet("Almoçar juntos", { at: "12:00", day: 1, who: "buddy" }),
        todo("Andar por todos os corredores", { at: "14:00", day: 1, who: "buddy" }),
        learn({ day: 2 }),
        todo("Separar cinco pedidos com alguém", { day: 3, who: "buddy" }),
        todo("Levantar e empilhar com alguém olhando", { day: 4, who: "buddy" }),
        meet("Conversar sobre a semana", { day: 5, who: "lead" }),
        learn({ day: 8 }),
        todo("Receber uma entrega", { day: 10, who: "lead" }),
        learn({ day: 14 }),
        meet("Conversar sobre o mês", { day: 20, who: "lead" }),
        say("Já pode cuidar de um corredor?", { day: 20 }),
      ],
      title: "Primeiro mês no depósito",
    },
  },
} as const satisfies ReadyPath;
