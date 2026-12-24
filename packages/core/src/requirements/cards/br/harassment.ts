import { type Requirement } from "../../requirement-contract";
import {
  CONSTITUTION,
  LEI_13146,
  LEI_7716,
  LEI_9029,
  PENAL_CODE,
  TST_MORAL,
  TST_SEXUAL,
} from "./lesson-texts";
import { CLT, LEI_14457, NR_1, NR_5 } from "./texts";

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
      todo: {
        en: "Open a way to report without a name",
        pt: "Abrir um canal de denúncia sem nome",
      },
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
  basis: "law",
  check: [],
  id: "br-harassment",
  languages: ["pt"],
  lessons: [
    {
      covers: ["harassment"],
      from: [{ article: "O que é", text: TST_MORAL.id }],
      title: { en: "What harassment is, and what it isn’t", pt: "O que é assédio, e o que não é" },
    },
    {
      covers: ["harassment"],
      from: [
        { article: "O que é", text: TST_SEXUAL.id },
        { article: "arts. 215-A e 216-A", text: PENAL_CODE.id },
      ],
      title: { en: "Sexual harassment", pt: "Assédio sexual" },
    },
    {
      covers: ["violence"],
      from: [
        { article: "arts. 147 e 147-A", text: PENAL_CODE.id },
        { article: "art. 483", text: CLT.id },
      ],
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
      title: { en: "Everybody gets the same respect", pt: "O mesmo respeito para todo mundo" },
    },
    {
      covers: ["harassment", "violence"],
      title: { en: "When you see it happen", pt: "Quando você vê acontecer" },
    },
    {
      covers: ["where-to-report", "conduct-rules", "reporting", "cipa-work"],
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
  online: {
    from: TRAINING,
    words: {
      en: "The law doesn’t choose a format. It wants one that people can access, that suits them and that works.",
      pt: "A lei não escolhe o formato. Ela quer um que as pessoas consigam acessar, que sirva para elas e que funcione.",
    },
  },
  places: [{ country: "BR" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "The law doesn’t say. Keep the date, what was taught and who took it.",
      pt: "A lei não diz. Guarde a data, o que foi ensinado e quem participou.",
    },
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
  ],
  time: { minimum: [], words: { en: "The law sets no hours.", pt: "A lei não define horas." } },
  when: {
    again: [{ from: TRAINING, months: 12 }],
    first: [],
    onChange: [],
    words: {
      en: "At least every 12 months. The law sets no date for somebody new.",
      pt: "Pelo menos a cada 12 meses. A lei não define um prazo para quem acabou de chegar.",
    },
  },
  who: {
    conditions: [
      { company: "hasCipa" },
      { people: { at: "workplace", min: 20 }, riskGrade: { min: 3 } },
      { people: { at: "workplace", min: 51 }, riskGrade: { max: 2, min: 2 } },
      { people: { at: "workplace", min: 81 }, riskGrade: { max: 1 } },
    ],
    from: [
      { article: "art. 23", text: LEI_14457.id },
      { article: "5.4.1, Quadro I", text: NR_5.id },
    ],
    people: { en: "Everybody, at every level", pt: "Todas as pessoas, de todos os níveis" },
    words: {
      en: "Every company with a CIPA, the safety committee. A workplace needs one from 20 employees at risk grade 3 or 4, from 51 at grade 2 and from 81 at grade 1.",
      pt: "Toda empresa com CIPA. Um local de trabalho precisa de uma a partir de 20 pessoas empregadas no grau de risco 3 ou 4, de 51 no grau 2 e de 81 no grau 1.",
    },
  },
};
