import { type Requirement } from "../../requirement-contract";
import {
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_ON_CHANGE,
  NR_TRAINING_PROOF,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_1, NR_6 } from "./texts";

const source = (article: string) => ({ article, text: NR_6.id });
const general = (article: string) => ({ article, text: NR_1.id });

export const brProtectiveEquipment: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("6.7.2, a")],
      id: "parts",
      words: { en: "The equipment and its parts", pt: "O equipamento e suas partes" },
    },
    {
      by: "lesson",
      from: [source("6.7.2, b")],
      id: "protects-from",
      words: { en: "The risk it protects you from", pt: "O risco contra o qual ele protege" },
    },
    {
      by: "lesson",
      from: [source("6.7.2, c")],
      id: "limits",
      words: { en: "What it doesn’t protect you from", pt: "O que ele não protege" },
    },
    {
      by: "lesson",
      from: [source("6.7.2, d")],
      id: "fit",
      words: { en: "How to wear and adjust it", pt: "Como usar e ajustar" },
    },
    {
      by: "lesson",
      from: [source("6.7.2, e")],
      id: "replace",
      words: { en: "When to repair or replace it", pt: "Quando consertar ou trocar" },
    },
    {
      by: "lesson",
      from: [source("6.7.2, f")],
      id: "clean",
      words: { en: "How to clean and store it", pt: "Como limpar e guardar" },
    },
    {
      by: "person",
      from: [source("6.7.2.1"), general("1.7.9.1")],
      id: "practice",
      who: {
        en: "An instructor the company names, with the signature of who answers for the training",
        pt: "Um instrutor indicado pela empresa, com a assinatura de quem responde pelo treinamento",
      },
      words: {
        en: "Practice with the real equipment, when it’s one that needs training",
        pt: "Prática com o equipamento de verdade, quando ele pede treinamento",
      },
    },
    {
      by: "company",
      from: [source("6.5.1, a, c, d e g")],
      id: "supply",
      todo: {
        en: "Give the equipment and note each delivery",
        pt: "Entregar o equipamento e registrar",
      },
      words: {
        en: "Approved equipment, free, replaced when damaged, with a record of each delivery",
        pt: "Equipamento aprovado, de graça, trocado quando estraga e com registro de cada entrega",
      },
    },
    ...NR_TRAINING_ASKS,
  ],
  basis: "law",
  check: [NR_TRAINING_TEST],
  id: "br-protective-equipment",
  languages: ["pt"],
  lessons: [
    {
      covers: ["parts", "protects-from"],
      title: { en: "What each one protects", pt: "O que cada um protege" },
    },
    {
      covers: ["limits"],
      title: { en: "Where the protection ends", pt: "Até onde vai a proteção" },
    },
    { covers: ["fit"], title: { en: "Put it on and adjust it", pt: "Vestir e ajustar" } },
    {
      covers: ["clean", "replace"],
      title: { en: "Clean it, store it, swap it", pt: "Limpar, guardar e trocar" },
    },
  ],
  name: { en: "Protective equipment", pt: "Equipamento de proteção" },
  needs: [
    {
      id: "equipment",
      words: {
        en: "Each piece of equipment, who wears it and the maker’s manual",
        pt: "Cada equipamento, quem usa e o manual do fabricante",
      },
    },
    ...NR_TRAINING_NEEDS,
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("6.7.1"), general("1.7.9 e 1.7.9.1")],
    words: {
      en: "The information and the theory, yes. Practice has to be in person, because this rule doesn’t allow it at a distance.",
      pt: "A informação e a teoria, sim. A prática precisa ser presencial, porque esta norma não autoriza que ela seja a distância.",
    },
  },
  places: [{ country: "BR" }],
  proof: {
    ...NR_TRAINING_PROOF,
    words: {
      en: "Record each delivery of equipment. When there’s training, give a certificate with name and signature, content, hours, date, place, instructors, and the signature of who answers for it.",
      pt: "Registre cada entrega de equipamento. Quando houver treinamento, emita um certificado com nome e assinatura, conteúdo, horas, data, local, instrutores e a assinatura de quem responde por ele.",
    },
  },
  subject: "protectiveEquipment",
  texts: [NR_6, NR_1],
  time: { minimum: [], words: { en: "The rule sets no hours.", pt: "A norma não define horas." } },
  when: {
    again: [{ from: [general("1.7.1.2 e 1.7.1.2.2")], months: "companySets" }],
    first: [{ countedFrom: "newRole", days: 0, from: [source("6.7.2"), general("1.7.1.2.1")] }],
    onChange: NR_TRAINING_ON_CHANGE,
    words: {
      en: "When the equipment is handed over. The company sets how often the training repeats.",
      pt: "Na entrega do equipamento. A empresa define de quanto em quanto tempo o treinamento se repete.",
    },
  },
  who: {
    conditions: [{ roles: ["equipmentWearer"], work: ["protectiveEquipment"] }],
    from: [source("6.2.1 e 6.7.2")],
    people: { en: "Whoever wears it", pt: "Quem usa o equipamento" },
    words: {
      en: "Every company that gives people protective equipment. Everybody who wears one gets the information. Training comes on top when the equipment calls for it.",
      pt: "Toda empresa que fornece equipamento de proteção. Todo mundo que usa recebe as informações. O treinamento vem junto quando o equipamento exige.",
    },
  },
};
