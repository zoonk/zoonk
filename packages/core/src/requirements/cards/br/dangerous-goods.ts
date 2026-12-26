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
      by: "person",
      from: [...DRIVERS, { article: "anexo I, produtos perigosos", text: SENATRAN_923.id }],
      id: "course",
      who: {
        en: "A driving school, SENAT or a public traffic school",
        pt: "Autoescola, SENAT ou escola pública de trânsito",
      },
      words: {
        en: "The course for driving with dangerous goods (MOPP), with the traffic department’s test",
        pt: "O curso MOPP, de transporte de produtos perigosos, com a prova do Detran",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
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
          from: [{ article: "anexo I, produtos perigosos", text: SENATRAN_923.id }],
          kind: "says",
          minutes: COURSE_MINUTES,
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
