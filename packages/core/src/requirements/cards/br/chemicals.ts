import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_PAID_TIME,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_PROOF,
  NR_TRAINING_STARTS,
} from "./nr-training";
import { NR_26 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_26.id });
const general = (article: string) => ({ article, text: NR_1.id });

export const brChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("26.5.2, a")],
      id: "labels",
      words: {
        en: "Reading the label and the safety data sheet",
        pt: "Ler o rótulo e a ficha com dados de segurança",
      },
    },
    {
      by: "lesson",
      from: [source("26.5.2, b")],
      id: "dangers",
      words: {
        en: "What’s dangerous, how to use it safely and what to do in an emergency",
        pt: "O que é perigoso, como usar com segurança e o que fazer numa emergência",
      },
    },
    {
      by: "company",
      from: [source("26.5.1"), source("26.4.3.1")],
      id: "sheets",
      todo: { en: "Leave the data sheets within reach", pt: "Deixar as fichas de segurança à mão" },
      words: {
        en: "The data sheet of each product they use, where people can read it. Whoever makes or imports a dangerous product writes its sheet",
        pt: "A ficha de segurança de cada produto usado, onde as pessoas possam ler. Quem faz a ficha é o fabricante ou o importador do produto perigoso",
      },
    },
    NR_PAID_TIME,
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: [general("1.7.1.2 e 1.7.1.2.2")], kind: "says", months: "companySets" }],
      first: [
        {
          countedFrom: "newRole",
          from: [general("1.7.1.2.1")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("26.5.2")],
      holds: [silent(NR_26, NR_1)],
      id: "them",
      lasts: [silent(NR_26, NR_1)],
      reaches: [{ does: ["chemicals"] }],
      starts: NR_TRAINING_STARTS,
      who: { en: "Whoever uses chemicals", pt: "Quem usa produtos químicos" },
    },
  ],
  id: "br-chemicals",
  languages: ["pt"],
  name: { en: "NR-26: Chemicals at work", pt: "NR-26: Produtos químicos no trabalho" },
  needs: [NR_TECHNICAL_LEAD],
  online: [
    {
      from: [general("1.7.9")],
      kind: "says",
      words: {
        en: "Yes, following NR-1’s rules for distance training.",
        pt: "Sim, seguindo as regras da NR-1 para o ensino a distância.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: NR_TRAINING_PROOF,
  subject: "chemicals",
  texts: [NR_26, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("26.5.2"), source("26.4.2.4")],
    words: {
      en: "Every company where somebody uses chemicals. Strong cleaners, paint, glue and hair products can be among them. A cleaner registered with Anvisa may come without the danger label, and whoever uses it still has to be trained.",
      pt: "Toda empresa em que alguém usa produtos químicos. Produto de limpeza forte, tinta, cola e produto de cabelo entram. Um produto de limpeza registrado na Anvisa pode vir sem o rótulo de perigo, e quem usa precisa do treinamento do mesmo jeito.",
    },
  },
});
