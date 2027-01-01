import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { NR_COST } from "./nr-training";
import {
  CLT,
  CONSTITUTION,
  LEI_13146,
  LEI_14457,
  LEI_7716,
  LEI_9029,
  PENAL_CODE,
  TST_MORAL,
  TST_SEXUAL,
} from "./texts/work-laws";
import { NR_1, NR_28, NR_5 } from "./texts/work-rules";

const TRAINING = [
  { article: "art. 23, IV", text: LEI_14457.id },
  { article: "1.4.1.1, c", text: NR_1.id },
];

export const brHarassment: Requirement = {
  asks: [
    {
      by: "lesson",
      from: TRAINING,
      id: "harassment",
      words: { en: "What harassment is", pt: "O que é assédio" },
    },
    {
      by: "lesson",
      from: TRAINING,
      id: "violence",
      words: { en: "Other violence at work", pt: "Outras violências no trabalho" },
    },
    { by: "lesson", from: TRAINING, id: "equality", words: { en: "Equality", pt: "Igualdade" } },
    {
      by: "lesson",
      from: TRAINING,
      id: "diversity",
      words: { en: "Diversity", pt: "Diversidade" },
    },
    {
      by: "lesson",
      from: TRAINING,
      id: "where-to-report",
      words: {
        en: "Where to report, inside and outside",
        pt: "Onde denunciar, dentro e fora da empresa",
      },
    },
    {
      by: "company",
      from: [
        { article: "art. 23, I", text: LEI_14457.id },
        { article: "1.4.1.1, a", text: NR_1.id },
      ],
      id: "conduct-rules",
      keptAs: "part",
      todo: {
        en: "Put your rules where everybody sees them",
        pt: "Deixar suas regras à vista de todo mundo",
      },
      words: {
        en: "Your rules on harassment and violence, shown to everybody",
        pt: "Suas regras sobre assédio e violência, à vista de todo mundo",
      },
    },
    {
      by: "company",
      from: [
        { article: "art. 23, II", text: LEI_14457.id },
        { article: "1.4.1.1, b", text: NR_1.id },
      ],
      id: "reporting",
      todo: { en: "Open a way to report without a name", pt: "Abrir um canal de denúncia anônima" },
      words: {
        en: "A way to report without giving a name, and somebody who looks into it and acts",
        pt: "Um jeito de denunciar sem dizer o nome, e alguém que apure e tome providências",
      },
    },
    {
      by: "company",
      from: [
        { article: "art. 23, III", text: LEI_14457.id },
        { article: "5.3.1, j", text: NR_5.id },
      ],
      id: "cipa-work",
      todo: { en: "Put it in what the CIPA does", pt: "Incluir o tema nas atividades da CIPA" },
      words: {
        en: "Harassment and violence in what the CIPA does",
        pt: "Assédio e violência nas atividades da CIPA",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [silent(LEI_14457)],
  check: [],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: TRAINING, kind: "says", months: 12 }],
      first: [{ kind: "silent", read: [LEI_14457.id] }],
      from: [
        { article: "art. 23", text: LEI_14457.id },
        ...TRAINING,
        { article: "5.4.1, Quadro I", text: NR_5.id },
      ],
      holds: [silent(LEI_14457)],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [LEI_14457.id] }],
      starts: [silent(LEI_14457)],
      who: { en: "Every employee, at every level", pt: "Quem é empregado, de todos os níveis" },
    },
  ],
  id: "br-harassment",
  languages: ["pt"],
  lessons: [
    {
      covers: ["harassment"],
      from: [{ article: "O que é", text: TST_MORAL.id }],
      picture: "magnifying glass",
      title: { en: "What harassment is, and what it isn’t", pt: "O que é assédio, e o que não é" },
    },
    {
      covers: ["harassment"],
      from: [
        { article: "O que é", text: TST_SEXUAL.id },
        { article: "arts. 215-A e 216-A", text: PENAL_CODE.id },
      ],
      picture: "hand",
      title: { en: "Sexual harassment", pt: "Assédio sexual" },
    },
    {
      covers: ["violence"],
      from: [
        { article: "arts. 147 e 147-A", text: PENAL_CODE.id },
        { article: "art. 483", text: CLT.id },
      ],
      picture: "warning triangle",
      title: { en: "Threats and humiliation", pt: "Ameaça e humilhação" },
    },
    {
      covers: ["equality", "diversity"],
      from: [
        { article: "art. 1º", text: LEI_9029.id },
        { article: "arts. 3º e 4º", text: LEI_7716.id },
        { article: "art. 34", text: LEI_13146.id },
        { article: "art. 461", text: CLT.id },
        { article: "art. 7º, XXX e XXXI", text: CONSTITUTION.id },
      ],
      picture: "handshake",
      title: { en: "Everybody gets the same respect", pt: "O mesmo respeito para todo mundo" },
    },
    {
      covers: ["harassment", "violence"],
      picture: "eye",
      title: { en: "When you see it happen", pt: "Quando você vê acontecer" },
    },
    {
      covers: ["where-to-report", "conduct-rules", "reporting", "cipa-work"],
      picture: "megaphone",
      title: { en: "How to report it here", pt: "Como denunciar aqui" },
    },
  ],
  name: { en: "Harassment and violence at work", pt: "Assédio e violência no trabalho" },
  needs: [
    {
      id: "policy",
      words: {
        en: "Your rules on harassment and violence",
        pt: "Suas regras sobre assédio e violência",
      },
    },
    {
      id: "reportingChannel",
      words: { en: "Where to report without giving a name", pt: "Onde denunciar sem dizer o nome" },
    },
    {
      id: "contacts",
      words: {
        en: "Two people anybody can turn to",
        pt: "Duas pessoas a quem qualquer um pode recorrer",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: TRAINING,
      kind: "says",
      words: {
        en: "The law doesn’t choose a format. It wants one that people can access, that suits them and that works.",
        pt: "A lei não escolhe o formato. Ela quer um que as pessoas possam acessar, que sirva para elas e que funcione.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [LEI_14457.id] }],
    keeps: [{ kind: "silent", read: [LEI_14457.id] }],
  },
  subject: "harassment",
  texts: [
    LEI_14457,
    NR_1,
    NR_5,
    TST_MORAL,
    TST_SEXUAL,
    PENAL_CODE,
    CLT,
    LEI_9029,
    LEI_7716,
    LEI_13146,
    CONSTITUTION,
    NR_28,
  ],
  who: {
    from: [
      { article: "art. 23", text: LEI_14457.id },
      { article: "5.4.1, Quadro I", text: NR_5.id },
      { article: "1.4.1.1, c", text: NR_1.id },
      { article: "5.4.2, 5.8.1, 5.8.2 e Anexo I, 1.1", text: NR_5.id },
      { article: "5.7.4.2", text: NR_5.id },
      { article: "5.7.4.3 e 5.7.4.4", text: NR_5.id },
    ],
    line: [
      {
        words: {
          en: "From 20 people in a workplace at risk grade 3 or 4, 51 at grade 2, 81 at grade 1",
          pt: "A partir de 20 pessoas no local com grau de risco 3 ou 4, 51 com grau 2, 81 com grau 1",
        },
      },
    ],
    words: {
      en: "Every company that has a CIPA, the safety committee, or has to have one. A workplace needs one from 20 employees at risk grade 3 or 4, from 51 at grade 2 and from 81 at grade 1. Companies that work at their clients’, building sites and seasonal businesses count in their own way.",
      pt: "Toda empresa que tem CIPA, ou que é obrigada a ter. Um local de trabalho precisa de uma a partir de 20 pessoas empregadas no grau de risco 3 ou 4, de 51 no grau 2 e de 81 no grau 1. Empresa que trabalha nos clientes, canteiro de obras e negócio de temporada fazem outra conta.",
    },
  },
};
