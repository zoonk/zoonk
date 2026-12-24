import { type Requirement } from "../../requirement-contract";
import {
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_ON_CHANGE,
  NR_TRAINING_PROOF,
  NR_TRAINING_PROOF_WORDS,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_1, NR_17_CHECKOUT } from "./texts";

const TRAINING_MINUTES = 120;

const source = (article: string) => ({ article, text: NR_17_CHECKOUT.id });

export const brCheckout: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("7.2, a")],
      id: "workstation",
      words: { en: "Your place at the checkout", pt: "O seu posto no caixa" },
    },
    {
      by: "lesson",
      from: [source("7.2, b")],
      id: "goods",
      words: { en: "Moving the goods", pt: "Como lidar com as mercadorias" },
    },
    {
      by: "lesson",
      from: [source("7.2, c")],
      id: "organization",
      words: {
        en: "How the work is organized: pace, breaks and help",
        pt: "Como o trabalho se organiza: ritmo, pausas e ajuda",
      },
    },
    {
      by: "lesson",
      from: [source("7.2, d")],
      id: "psychosocial",
      words: {
        en: "Pressure, respect and dignity at work",
        pt: "Pressão, respeito e dignidade no trabalho",
      },
    },
    {
      by: "lesson",
      from: [source("7.2, e")],
      id: "illnesses",
      words: {
        en: "The injuries and illnesses most common at the checkout",
        pt: "As lesões e doenças mais comuns em quem trabalha no caixa",
      },
    },
    {
      by: "company",
      from: [source("7.4")],
      id: "handout",
      todo: { en: "Hand out the course material", pt: "Entregar o material do curso" },
      words: {
        en: "Course material on these five topics",
        pt: "Material do curso sobre esses cinco pontos",
      },
    },
    {
      by: "company",
      from: [source("7.6")],
      id: "contributors",
      todo: { en: "Bring in your occupational doctor", pt: "Envolver a medicina do trabalho" },
      words: {
        en: "Your occupational doctor, and the safety team and CIPA if you have them, take part in the content and in judging the results",
        pt: "A medicina do trabalho, e a equipe de segurança e a CIPA quando existem, participam do conteúdo e da avaliação dos resultados",
      },
    },
    {
      by: "company",
      from: [source("7.3")],
      id: "changes",
      todo: {
        en: "Tell people before their work changes",
        pt: "Avisar antes de mudar o jeito de trabalhar",
      },
      words: {
        en: "Telling people before the way they work changes",
        pt: "Aviso às pessoas antes de mudar o jeito de trabalhar",
      },
    },
    ...NR_TRAINING_ASKS,
  ],
  basis: "law",
  check: [NR_TRAINING_TEST],
  id: "br-checkout",
  languages: ["pt"],
  lessons: [
    {
      covers: ["illnesses"],
      title: { en: "What hurts at the checkout", pt: "O que dói em quem fica no caixa" },
    },
    { covers: ["workstation"], title: { en: "Set up your place", pt: "Ajuste o seu posto" } },
    {
      covers: ["goods"],
      title: { en: "Move goods without strain", pt: "Mercadoria sem esforço demais" },
    },
    {
      covers: ["organization"],
      title: { en: "Pace, breaks and help", pt: "Ritmo, pausas e ajuda" },
    },
    { covers: ["psychosocial"], title: { en: "Respect at the checkout", pt: "Respeito no caixa" } },
  ],
  name: { en: "Health at the checkout", pt: "Saúde no caixa do supermercado" },
  needs: [
    {
      id: "equipment",
      words: {
        en: "The checkouts, chairs and scales people use",
        pt: "Os caixas, as cadeiras e as balanças que as pessoas usam",
      },
    },
    {
      id: "contacts",
      words: {
        en: "Who to call for help or to leave the checkout",
        pt: "Quem chamar para pedir ajuda ou sair do posto",
      },
    },
    ...NR_TRAINING_NEEDS,
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("7.5"), { article: "1.7.9", text: NR_1.id }],
    words: {
      en: "Yes. The company picks the format, in person or at a distance.",
      pt: "Sim. A empresa escolhe o formato, presencial ou a distância.",
    },
  },
  places: [{ country: "BR" }],
  proof: { ...NR_TRAINING_PROOF, words: NR_TRAINING_PROOF_WORDS },
  subject: "checkout",
  texts: [NR_17_CHECKOUT, NR_1],
  time: {
    minimum: [{ from: [source("7.2.1")], minutes: TRAINING_MINUTES }],
    words: {
      en: "At least 2 hours each time, inside working hours.",
      pt: "Pelo menos 2 horas de cada vez, durante a jornada.",
    },
  },
  when: {
    again: [{ from: [source("7.2.1")], months: 12 }],
    first: [{ countedFrom: "firstDay", days: 30, from: [source("7.2.1")] }],
    onChange: NR_TRAINING_ON_CHANGE,
    words: {
      en: "By the 30th day after being hired, and every year.",
      pt: "Até o 30º dia depois da contratação, e todo ano.",
    },
  },
  who: {
    conditions: [{ roles: ["checkoutOperator"], work: ["selfServiceStore"] }],
    from: [source("2.1 e 7.1")],
    people: { en: "Whoever works at the checkout", pt: "Quem trabalha no caixa" },
    words: {
      en: "Supermarkets, wholesalers and other stores with self-service and checkouts.",
      pt: "Supermercados, atacados e outras lojas com autosserviço e caixas.",
    },
  },
};
