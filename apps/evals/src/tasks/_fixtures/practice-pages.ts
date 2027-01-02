import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { READY_SITUATIONS } from "@zoonk/core/practice/ready/ready-situations";
import { pickScene } from "@zoonk/core/practice/scene";

/** A made-up shop, so the rules are also measured on a page that isn't one of ours or in English. */
export const LATE_CAKE_PAGE: PracticePage = {
  goals: ["Descobrir do que ela precisa", "Dizer só o que é verdade", "Combinar uma hora"],
  needsAsking: true,
  offer:
    "Dá para mandar outro igual até as 18h30. A loja tem um bolo de chocolate simples pronto agora, que chega em 40 minutos. Você pode devolver os R$ 180.",
  opening: "Oi, encomendei um bolo para as duas e já são quase quatro. Cadê?",
  person: {
    about: "com pressa, sem ser grossa",
    age: 41,
    gender: "woman",
    name: "Marta Nogueira",
    relation: "cliente da confeitaria",
  },
  secrets: [
    {
      cues: [],
      hides: "A festa é às cinco, e é o primeiro aniversário do filho desde a separação.",
      limit:
        "Um bolo na casa dela antes das cinco e quinze, mesmo que seja outro. Depois disso, o dinheiro de volta.",
    },
    {
      cues: [],
      hides: "Uma das crianças da festa tem alergia a amendoim, e o bolo dela era sem amendoim.",
      limit:
        "Um bolo que alguém garanta que não tem amendoim, até as sete da noite. Sem essa garantia, o dinheiro de volta.",
    },
  ],
  starts: "annoyed",
  story: "Ela encomendou um bolo para as duas da tarde. São 15h40 e o entregador não atende.",
  title: "O bolo não chegou",
  wants: "O bolo dela.",
  worse: [
    "“Infelizmente”",
    "Pedir desculpa de novo sem fazer nada",
    "Pedir o número do pedido outra vez",
  ],
};

function getReadyPage(id: string): PracticePage {
  const ready = READY_SITUATIONS.find((situation) => situation.id === id);

  if (!ready) {
    throw new Error(`No ready situation is called "${id}"`);
  }

  return ready.page;
}

export function getReadyScene(id: string, secret = 0): PracticeScene {
  return pickScene({ page: getReadyPage(id), timesBefore: secret });
}

export const LATE_CAKE = pickScene({ page: LATE_CAKE_PAGE, timesBefore: 0 });
export const PEANUT_CAKE = pickScene({ page: LATE_CAKE_PAGE, timesBefore: 1 });

export const other = (words: string): PracticeSaid => ({ side: "other", words });
export const person = (words: string): PracticeSaid => ({ side: "person", words });
