import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { DECREE_11795, LEI_14611 } from "./texts/work-laws";

const PLAN = [{ article: "art. 3º, II, a", text: DECREE_11795.id }];

export const brEqualPay: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: PLAN,
      id: "fairness",
      words: {
        en: "Equal chances for women and men at work",
        pt: "Equidade entre mulheres e homens no trabalho",
      },
    },
    {
      by: "company",
      from: [
        ...PLAN,
        { article: "art. 3º, II, b e c, e § 1º", text: DECREE_11795.id },
        { article: "art. 4º, II", text: DECREE_11795.id },
      ],
      id: "plan",
      todo: { en: "Write the plan, and carry it out", pt: "Escrever e cumprir o plano de ação" },
      words: {
        en: "A plan to fix it, written within 90 days of the ministry’s notice and carried out with the union and the employees. It has goals and dates, courses that help women get in, stay and move up, and work on diversity",
        pt: "Um plano de ação para corrigir isso, escrito em até 90 dias depois do aviso do ministério e cumprido, com o sindicato e os empregados. Ele tem metas e prazos, formação para mulheres entrarem, ficarem e crescerem, e ações de diversidade",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [silent(DECREE_11795)],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(DECREE_11795)],
      first: [silent(DECREE_11795)],
      from: PLAN,
      holds: [silent(DECREE_11795)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(DECREE_11795)],
      starts: [silent(DECREE_11795)],
      who: {
        en: "Managers, whoever leads, and employees",
        pt: "Gestores, lideranças e empregados",
      },
    },
  ],
  id: "br-equal-pay",
  languages: ["pt"],
  name: { en: "Equal pay for women and men", pt: "Igualdade salarial" },
  online: [silent(DECREE_11795)],
  places: [{ country: "BR" }],
  proof: { keepFor: [silent(DECREE_11795)], keeps: [silent(DECREE_11795)] },
  subject: "equalPay",
  texts: [DECREE_11795, LEI_14611],
  who: {
    from: [
      { article: "art. 1º, parágrafo único", text: DECREE_11795.id },
      ...PLAN,
      { article: "art. 5º, § 2º", text: LEI_14611.id },
    ],
    line: [
      {
        words: {
          en: "From 100 employees, where the ministry found unequal pay or pay criteria",
          pt: "A partir de 100 empregados, onde o ministério achou salário ou critério de salário desigual",
        },
      },
    ],
    words: {
      en: "Private companies with 100 employees or more where the Ministry of Labor found unequal pay between women and men, or unequal criteria for it.",
      pt: "Empresas privadas com 100 ou mais empregados em que o Ministério do Trabalho encontrou desigualdade de salário entre mulheres e homens, ou de critérios para definir o salário.",
    },
  },
});
