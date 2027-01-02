import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  CGU_REPORTING,
  DECRETO_10889,
  DECRETO_11129,
  LEI_12846,
  LEI_13608,
  LEI_14133,
} from "./texts/integrity";
import { PENAL_CODE } from "./texts/work-laws";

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
      todo: { en: "Have your leaders back it in public", pt: "Ter o apoio público da liderança" },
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
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [silent(DECRETO_11129)],
  check: [],
  cost: [
    {
      from: [decree("art. 23, V")],
      kind: "says",
      words: {
        en: "Nothing for not giving it. A company punished for corruption without a program like this misses a discount on the fine, of up to 5% of the sales the fine is worked out from.",
        pt: "Nada por não dar o treinamento. Uma empresa punida por corrupção sem um programa assim perde um desconto na multa, de até 5% do faturamento usado no cálculo.",
      },
    },
  ],
  groups: [
    {
      again: [{ from: [TRAINING], kind: "says", months: "companySets" }],
      first: [{ kind: "silent", read: [DECRETO_11129.id] }],
      from: [
        decree("art. 23, V, art. 56 e art. 57, II e III"),
        law("art. 7º, VIII"),
        { article: "art. 6º, XXII, art. 25, § 4º, e art. 182", text: LEI_14133.id },
      ],
      holds: [silent(DECRETO_11129)],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [DECRETO_11129.id] }],
      starts: [silent(DECRETO_11129)],
      who: { en: "Everybody, directors included", pt: "Todo mundo, a diretoria também" },
    },
  ],
  id: "br-corruption",
  languages: ["pt"],
  lessons: [
    {
      covers: ["bribes"],
      from: [{ article: "arts. 317, 332 e 333", text: PENAL_CODE.id }],
      picture: "banknote",
      title: { en: "“Can you help me out?”", pt: "“Dá para agilizar?”" },
    },
    {
      covers: ["gifts"],
      picture: "gift box",
      title: { en: "Gifts, lunches and trips", pt: "Presentes, almoços e viagens" },
    },
    {
      covers: ["public-sector"],
      picture: "bank",
      title: { en: "Dealing with the government", pt: "Quando o assunto é governo" },
    },
    {
      covers: ["code", "code-of-conduct", "speak-up", "reporting"],
      from: [
        { article: "arts. 4º-A a 4º-C", text: LEI_13608.id },
        { article: "Fala.BR", text: CGU_REPORTING.id },
      ],
      picture: "megaphone",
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
  online: [{ kind: "silent", read: [DECRETO_11129.id] }],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [DECRETO_11129.id] }],
    keeps: [{ kind: "silent", read: [DECRETO_11129.id] }],
  },
  subject: "corruption",
  texts: [DECRETO_11129, LEI_12846, DECRETO_10889, LEI_14133, PENAL_CODE, LEI_13608, CGU_REPORTING],
  who: {
    from: [
      decree("art. 23, V, art. 56 e art. 57, II e III"),
      law("art. 7º, VIII"),
      { article: "art. 6º, XXII, art. 25, § 4º, e art. 182", text: LEI_14133.id },
    ],
    words: {
      en: "This decree orders no company to give it. When one is punished for corruption, a program like this, already in use, can lower the fine, and regular training is one of the things that’s judged. Whoever wins one of the largest public contracts, above an amount the government adjusts every year, has to have a program within 6 months of signing.",
      pt: "Este decreto não obriga nenhuma empresa. Quando uma é punida por corrupção, um programa assim, já em uso, pode diminuir a multa, e o treinamento periódico é um dos pontos avaliados. Quem ganha um contrato público de grande vulto, acima de um valor que o governo corrige todo ano, precisa ter um programa em até 6 meses depois da assinatura.",
    },
  },
};
