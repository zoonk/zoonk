import { type RubricsByBand } from "./rubric-bands";

export const OPINION_POINTS: RubricsByBand = {
  children: [
    {
      codes: ["EF35LP15", "W.2.1", "W.3.1", "W.4.1", "W.5.1"],
      criterion: { en: "The opinion", es: "La opinión", pt: "A opinião" },
      description: {
        en: "It says clearly what the writer thinks.",
        es: "Dice con claridad lo que piensa quien escribe.",
        pt: "Diz com clareza o que quem escreve pensa.",
      },
      key: "side",
      steps: [
        {
          en: "The reader can tell what the writer thinks, though it’s never said outright.",
          es: "Se nota lo que piensa quien escribe, aunque nunca lo dice del todo.",
          pt: "Dá para perceber o que quem escreve pensa, mas isso nunca é dito.",
        },
        {
          en: "It’s about the topic, but what the writer thinks changes or is hard to tell.",
          es: "Habla del tema, pero lo que piensa cambia o cuesta saberlo.",
          pt: "Fala do tema, mas o que quem escreve pensa muda ou é difícil de saber.",
        },
        {
          en: "It doesn’t say what the writer thinks yet.",
          es: "Todavía no dice lo que piensa quien escribe.",
          pt: "Ainda não diz o que quem escreve pensa.",
        },
      ],
    },
    {
      codes: ["EF35LP15", "W.2.1", "W.3.1", "W.4.1", "W.5.1"],
      criterion: { en: "The reasons", es: "Las razones", pt: "Os motivos" },
      description: {
        en: "It gives reasons, each with something from real life that shows it.",
        es: "Da razones, cada una con algo de la vida real que la muestra.",
        pt: "Dá motivos, cada um com algo da vida real que mostra por quê.",
      },
      key: "reasons",
      steps: [
        {
          en: "It gives reasons, and at least one has something from real life.",
          es: "Da razones, y al menos una tiene algo de la vida real.",
          pt: "Dá motivos, e pelo menos um tem algo da vida real.",
        },
        {
          en: "It gives a reason, with nothing that shows it.",
          es: "Da una razón, sin nada que la muestre.",
          pt: "Dá um motivo, sem nada que mostre por quê.",
        },
        {
          en: "It gives no reason yet.",
          es: "Todavía no da ninguna razón.",
          pt: "Ainda não dá nenhum motivo.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP05", "W.9-10.1", "W.11-12.1"],
      criterion: { en: "The position", es: "La postura", pt: "A tese" },
      description: {
        en: "It takes a precise position and keeps to it, saying where it stops applying.",
        es: "Toma una postura precisa y la sostiene, y dice hasta dónde llega.",
        pt: "Assume uma posição precisa e a sustenta, dizendo até onde ela vale.",
      },
      key: "side",
      steps: [
        {
          en: "It takes a precise position and keeps to it, but names no limit.",
          es: "Toma una postura precisa y la sostiene, pero no dice hasta dónde llega.",
          pt: "Assume uma posição precisa e a sustenta, mas não diz até onde ela vale.",
        },
        {
          en: "It takes a position, but a broad one, or one that shifts.",
          es: "Toma una postura, pero es muy amplia o va cambiando.",
          pt: "Assume uma posição, mas ampla demais ou que vai mudando.",
        },
        {
          en: "It describes the topic and takes no position yet.",
          es: "Describe el tema y todavía no toma una postura.",
          pt: "Descreve o tema e ainda não assume uma posição.",
        },
      ],
    },
    {
      codes: ["EM13LP05", "W.9-10.1", "W.11-12.1"],
      criterion: { en: "The argument", es: "El argumento", pt: "Os argumentos" },
      description: {
        en: "It backs each claim with evidence, explains the link, and answers the strongest objection.",
        es: "Apoya cada afirmación con pruebas, explica la relación y responde a la objeción más fuerte.",
        pt: "Apoia cada afirmação em evidências, explica a ligação e responde à objeção mais forte.",
      },
      key: "reasons",
      steps: [
        {
          en: "It backs its claims and explains the link, but leaves the strongest objection unanswered.",
          es: "Apoya lo que afirma y explica la relación, pero no responde a la objeción más fuerte.",
          pt: "Apoia o que afirma e explica a ligação, mas não responde à objeção mais forte.",
        },
        {
          en: "Some claims have evidence, and the link is left to the reader.",
          es: "Algunas afirmaciones tienen pruebas, y la relación queda para quien lee.",
          pt: "Algumas afirmações têm evidências, e a ligação fica para quem lê.",
        },
        {
          en: "It makes claims with no evidence yet.",
          es: "Afirma cosas, todavía sin pruebas.",
          pt: "Faz afirmações, ainda sem evidências.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF08LP03", "EF09LP03", "W.6.1", "W.7.1", "W.8.1"],
      criterion: { en: "The opinion", es: "La opinión", pt: "A opinião" },
      description: {
        en: "It takes a side early and stays with it to the end.",
        es: "Toma partido al principio y lo mantiene hasta el final.",
        pt: "Toma um lado logo no começo e fica com ele até o fim.",
      },
      key: "side",
      steps: [
        {
          en: "It takes a side and keeps it, but the reader waits to find out which.",
          es: "Toma partido y lo mantiene, pero tarda en decir cuál.",
          pt: "Toma um lado e fica com ele, mas demora a dizer qual.",
        },
        {
          en: "It takes a side, then drifts from it.",
          es: "Toma partido y luego se aleja de él.",
          pt: "Toma um lado e depois se afasta dele.",
        },
        {
          en: "It doesn’t take a side yet.",
          es: "Todavía no toma partido.",
          pt: "Ainda não toma um lado.",
        },
      ],
    },
    {
      codes: ["EF08LP03", "EF09LP03", "W.6.1", "W.7.1", "W.8.1"],
      criterion: { en: "The reasons", es: "Las razones", pt: "Os argumentos" },
      description: {
        en: "It backs each reason with a fact or an example, and answers someone who disagrees.",
        es: "Apoya cada razón con un dato o un ejemplo, y responde a quien no está de acuerdo.",
        pt: "Apoia cada motivo com um fato ou um exemplo e responde a quem discorda.",
      },
      key: "reasons",
      steps: [
        {
          en: "Each reason has a fact or an example, but nobody who disagrees gets an answer.",
          es: "Cada razón tiene un dato o un ejemplo, pero no responde a quien no está de acuerdo.",
          pt: "Cada motivo tem um fato ou um exemplo, mas quem discorda fica sem resposta.",
        },
        {
          en: "Some reasons have a fact or an example, and others are only stated.",
          es: "Algunas razones tienen un dato o un ejemplo, y otras solo se dicen.",
          pt: "Alguns motivos têm um fato ou um exemplo, e outros são só ditos.",
        },
        {
          en: "It repeats the opinion instead of giving reasons.",
          es: "Repite la opinión en vez de dar razones.",
          pt: "Repete a opinião em vez de dar motivos.",
        },
      ],
    },
  ],
};
