import { type Requirement } from "../../requirement-contract";
import { CGU_REPORTING, LEI_13608, PENAL_CODE } from "./lesson-texts";
import { DECRETO_10889, DECRETO_11129, LEI_12846, LEI_14133 } from "./texts";

const decree = (article: string) => ({ article, text: DECRETO_11129.id });
const law = (article: string) => ({ article, text: LEI_12846.id });

const TRAINING = decree("art. 57, IV");

export const brCorruption: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, law("art. 5º, I a III")],
      id: "bribes",
      words: {
        en: "What counts as a bribe, even through somebody else",
        pt: "O que é propina, mesmo por meio de outra pessoa",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, { article: "art. 5º, V a VII, e art. 17", text: DECRETO_10889.id }],
      id: "gifts",
      words: {
        en: "Gifts, meals and trips: what a federal official can’t take",
        pt: "Presentes, refeições e viagens: o que um agente público federal não pode aceitar",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, decree("art. 57, VIII"), law("art. 5º, IV e V")],
      id: "public-sector",
      words: {
        en: "Public bids, contracts, permits and inspections",
        pt: "Licitações, contratos, licenças e fiscalizações",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, decree("art. 57, II")],
      id: "code",
      words: { en: "The company’s code of conduct", pt: "O código de conduta da empresa" },
    },
    {
      by: "lesson",
      from: [TRAINING, decree("art. 57, X")],
      id: "speak-up",
      words: {
        en: "How to report, and the protection of whoever reports in good faith",
        pt: "Como denunciar, e a proteção de quem denuncia de boa-fé",
      },
    },
    {
      by: "company",
      from: [decree("art. 57, I")],
      id: "leadership",
      todo: {
        en: "Have your leaders back it in public",
        pt: "Ter a liderança apoiando à vista de todos",
      },
      words: {
        en: "Leaders who back the program where everybody can see it",
        pt: "Uma liderança que apoia o programa à vista de todo mundo",
      },
    },
    {
      by: "company",
      from: [decree("art. 57, II e III")],
      id: "code-of-conduct",
      keptAs: "part",
      todo: { en: "Write a code of conduct", pt: "Escrever um código de conduta" },
      words: {
        en: "A code of conduct for everybody, and for suppliers when needed",
        pt: "Um código de conduta para todo mundo, e para fornecedores quando preciso",
      },
    },
    {
      by: "company",
      from: [decree("art. 57, X")],
      id: "reporting",
      todo: { en: "Open a way to report", pt: "Abrir um canal de denúncia" },
      words: {
        en: "A way to report, open to employees and to outsiders",
        pt: "Um canal de denúncia aberto a quem é da empresa e a quem é de fora",
      },
    },
  ],
  basis: "defense",
  check: [],
  id: "br-corruption",
  languages: ["pt"],
  lessons: [
    {
      covers: ["bribes"],
      from: [{ article: "arts. 317, 332 e 333", text: PENAL_CODE.id }],
      title: { en: "“Can you help me out?”", pt: "“Dá para agilizar?”" },
    },
    {
      covers: ["gifts"],
      title: { en: "Gifts, lunches and trips", pt: "Presentes, almoços e viagens" },
    },
    {
      covers: ["public-sector"],
      title: { en: "Dealing with the government", pt: "Quando o assunto é governo" },
    },
    {
      covers: ["code", "code-of-conduct", "speak-up", "reporting"],
      from: [
        { article: "arts. 4º-A a 4º-C", text: LEI_13608.id },
        { article: "Fala.BR", text: CGU_REPORTING.id },
      ],
      title: { en: "Our rules, and how to report", pt: "Nossas regras, e como denunciar" },
    },
  ],
  name: { en: "Gifts and corruption", pt: "Presentes e corrupção" },
  needs: [
    {
      id: "policy",
      words: {
        en: "Your code of conduct, with your rule on gifts",
        pt: "Seu código de conduta, com a regra sobre presentes",
      },
    },
    { id: "reportingChannel", words: { en: "Where to report", pt: "Onde denunciar" } },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [],
    words: { en: "Yes. The rule asks for no format.", pt: "Sim. A norma não pede um formato." },
  },
  places: [{ country: "BR" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "The rule names no document. The company is the one who has to show that the program existed before the problem and was in use. Keep dates, content and who took it.",
      pt: "A norma não cita um documento. É a empresa que precisa mostrar que o programa já existia antes do problema e funcionava. Guarde datas, conteúdo e quem participou.",
    },
  },
  subject: "corruption",
  texts: [DECRETO_11129, LEI_12846, DECRETO_10889, LEI_14133, PENAL_CODE, LEI_13608, CGU_REPORTING],
  time: { minimum: [], words: { en: "The rule sets no hours.", pt: "A norma não define horas." } },
  when: {
    again: [{ from: [TRAINING], months: "companySets" }],
    first: [],
    onChange: [],
    words: {
      en: "From time to time. The company sets how often.",
      pt: "De tempos em tempos. A empresa define a frequência.",
    },
  },
  who: {
    conditions: [],
    from: [
      decree("art. 23, V, art. 56 e art. 57, II e III"),
      law("art. 7º, VIII"),
      { article: "art. 6º, XXII, art. 25, § 4º, e art. 182", text: LEI_14133.id },
    ],
    people: { en: "Everybody, directors included", pt: "Todo mundo, a diretoria também" },
    words: {
      en: "This decree orders no company to give it. When one is punished for corruption, a program like this, already in use, can lower the fine, and regular training is one of the things that’s judged. Whoever wins one of the largest public contracts has to have a program.",
      pt: "Este decreto não obriga nenhuma empresa. Quando uma é punida por corrupção, um programa assim, já em uso, pode diminuir a multa, e o treinamento periódico é um dos pontos avaliados. Quem ganha um contrato público de grande vulto, os de maior valor, precisa ter um programa.",
    },
  },
};
