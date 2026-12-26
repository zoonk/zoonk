import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CFC_1721, COFECI_1336, LEI_9613 } from "./texts/integrity";

const source = (article: string) => ({ article, text: COFECI_1336.id });

const TRAINING = [source("art. 3º, § 1º"), source("art. 3º, § 1º, II")];

export const brMoneyLaundering: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: TRAINING,
      id: "policy",
      words: {
        en: "Your company’s rules against money laundering, and what looks strange in a sale",
        pt: "As regras da empresa contra lavagem de dinheiro, e o que é estranho numa venda",
      },
    },
    {
      by: "company",
      from: [source("art. 3º, § 1º")],
      id: "written",
      todo: {
        en: "Write the rules and have the owner approve them",
        pt: "Escrever as regras, com a aprovação de quem comanda",
      },
      words: {
        en: "Written rules, approved by whoever runs the company",
        pt: "Regras por escrito, aprovadas por quem comanda a empresa",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [silent(COFECI_1336)],
  cost: [
    {
      from: [source("sanções"), { article: "art. 12", text: LEI_9613.id }],
      kind: "says",
      words: {
        en: "A warning, a fine, or losing the license to work.",
        pt: "Advertência, multa ou perda da autorização para funcionar.",
      },
    },
  ],
  groups: [
    {
      again: [{ from: TRAINING, kind: "says", months: "companySets" }],
      first: [silent(COFECI_1336)],
      from: TRAINING,
      holds: [silent(COFECI_1336)],
      id: "employees",
      isEveryone: true,
      lasts: [silent(COFECI_1336)],
      starts: [silent(COFECI_1336)],
      who: { en: "The agency’s employees", pt: "Quem trabalha na imobiliária" },
    },
  ],
  id: "br-money-laundering",
  languages: ["pt"],
  name: { en: "Money laundering, in real estate", pt: "Lavagem de dinheiro em imobiliárias" },
  online: [silent(COFECI_1336)],
  places: [{ country: "BR" }],
  proof: { keepFor: [silent(COFECI_1336)], keeps: [silent(COFECI_1336)] },
  subject: "moneyLaundering",
  texts: [COFECI_1336, LEI_9613, CFC_1721],
  who: {
    from: [
      source("art. 1º"),
      source("art. 3º, § 1º"),
      source("art. 3º, § 2º"),
      { article: "art. 5º", text: CFC_1721.id },
    ],
    line: [
      {
        words: {
          en: "Who sells homes, with more than 10 employees, R$ 1 million a year or 5 sales a month",
          pt: "Quem vende imóveis, com mais de 10 empregados, R$ 1 milhão por ano ou 5 vendas por mês",
        },
      },
    ],
    words: {
      en: "Whoever sells or brokers property, with more than 10 employees, R$ 1 million a year in sales or 5 deals a month. Accountants have rules of their own on this, which don’t speak of training.",
      pt: "Quem vende ou intermedeia imóveis, com mais de 10 funcionários, faturamento de R$ 1 milhão por ano ou 5 transações por mês. Contadores têm regras próprias sobre isso, que não falam em treinamento.",
    },
  },
  work: ["moneyOrHomes"],
});
