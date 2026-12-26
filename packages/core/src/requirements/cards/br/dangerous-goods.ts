import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CONTRAN_1020, CTB, SENATRAN_923 } from "./texts/traffic";

const COURSE_MINUTES = 3000;

const traffic = (article: string) => ({ article, text: CONTRAN_1020.id });

const DRIVERS = [{ article: "art. 145, IV", text: CTB.id }, traffic("art. 67, III")];

export const brDangerousGoods: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        ...DRIVERS,
        { article: "anexo I, produtos perigosos", text: SENATRAN_923.id },
        traffic("art. 68"),
        traffic("art. 72"),
      ],
      id: "course",
      words: {
        en: "The course for driving with dangerous goods (MOPP), from a driving school, SENAT or a public traffic school, with the traffic department’s test, both on record in Renach",
        pt: "O curso MOPP, em autoescola, no SENAT ou em escola pública de trânsito, com a prova do Detran, os dois registrados no Renach",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [traffic("art. 68")],
      kind: "says",
      words: {
        en: "A fitness exam. One that’s still good, with no limits on it, counts",
        pt: "O exame de aptidão física e mental. Vale um que ainda esteja na validade e sem restrições",
      },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(CONTRAN_1020)],
      first: [{ countedFrom: "newRole", from: DRIVERS, kind: "says", limits: [{ days: 0 }] }],
      from: DRIVERS,
      holds: [silent(CONTRAN_1020)],
      id: "drivers",
      lasts: [
        {
          from: [
            { article: "anexo I, produtos perigosos", text: SENATRAN_923.id },
            { article: "anexo I, aproveitamento de estudos", text: SENATRAN_923.id },
          ],
          kind: "says",
          minutes: COURSE_MINUTES,
          words: {
            en: "Whoever took another special driver’s course may have part of it counted. The school decides, and still teaches at least 15 hours.",
            pt: "Quem já fez outro curso especializado pode aproveitar parte dele. A escola decide, e ainda dá pelo menos 15 horas.",
          },
        },
      ],
      reaches: [{ does: ["dangerousGoods"] }],
      starts: [silent(CONTRAN_1020)],
      who: { en: "Whoever drives with them", pt: "Quem dirige com a carga" },
    },
  ],
  id: "br-dangerous-goods",
  languages: ["pt"],
  name: { en: "MOPP: Driving with dangerous goods", pt: "MOPP: Transporte de produtos perigosos" },
  online: [
    {
      from: [traffic("art. 69 e 70")],
      kind: "says",
      words: {
        en: "Yes, from a school the traffic department accepts. A course of ours doesn’t count.",
        pt: "Sim, numa escola aceita pelo órgão de trânsito. Um curso nosso não vale.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "dangerousGoods",
  texts: [CTB, CONTRAN_1020, SENATRAN_923],
  who: {
    from: DRIVERS,
    words: {
      en: "Every company whose drivers carry dangerous goods, such as fuel, gas, paint or batteries. Small loads may be left out: the transport agency (ANTT) says which, and we haven’t read that rule. The other people who pack or load may have rules there too.",
      pt: "Toda empresa em que alguém dirige com produtos perigosos, como combustível, gás, tinta ou baterias. Cargas pequenas podem ficar de fora: quem diz quais é a ANTT, e não lemos essa norma. Quem embala ou carrega também pode ter regras lá.",
    },
  },
});
