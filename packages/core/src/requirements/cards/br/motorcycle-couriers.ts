import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CONTRAN_1020, LEI_12009, SENATRAN_923 } from "./texts/traffic";
import { CLT } from "./texts/work-laws";

const COURSE_MINUTES = 1800;

const law = (article: string) => ({ article, text: LEI_12009.id });
const traffic = (article: string) => ({ article, text: CONTRAN_1020.id });

export const brMotorcycleCouriers: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        law("art. 1º e 2º"),
        traffic("art. 67, VII"),
        { article: "anexo I, motocicleta", text: SENATRAN_923.id },
      ],
      id: "course",
      who: {
        en: "A driving school, SENAT or a public traffic school",
        pt: "Autoescola, SENAT ou escola pública de trânsito",
      },
      words: {
        en: "The course for motorcycle couriers, with the traffic department’s test",
        pt: "O curso de motofretista, com a prova do Detran",
      },
    },
    {
      by: "company",
      from: [law("art. 2º, I, II e IV")],
      id: "license",
      todo: { en: "See each courier’s license", pt: "Conferir a habilitação de cada motoboy" },
      words: {
        en: "Couriers of 21 or older, with a motorcycle license for 2 years, in a vest that reflects light",
        pt: "Motoboys com 21 anos ou mais, habilitados na categoria há 2 anos e com colete refletivo",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [silent(LEI_12009)],
  cost: [
    {
      from: [law("art. 7º"), { article: "art. 201", text: CLT.id }],
      kind: "says",
      words: {
        en: "Whoever employs or keeps hiring a courier without it breaks the law too, and can be fined.",
        pt: "Quem emprega ou contrata sempre um motoboy sem o curso também comete infração, e pode ser multado.",
      },
    },
  ],
  groups: [
    {
      again: [silent(LEI_12009, CONTRAN_1020)],
      first: [
        {
          countedFrom: "newRole",
          from: [law("art. 1º e 2º")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [law("art. 1º e 2º")],
      holds: [silent(LEI_12009, CONTRAN_1020)],
      id: "couriers",
      lasts: [
        {
          from: [{ article: "anexo I, motocicleta", text: SENATRAN_923.id }],
          kind: "says",
          minutes: COURSE_MINUTES,
        },
      ],
      reaches: [{ does: ["motorcycleDeliveries"] }],
      starts: [silent(LEI_12009, CONTRAN_1020)],
      who: {
        en: "Whoever delivers by motorcycle, employed or hired again and again",
        pt: "Quem faz entrega de moto, com carteira assinada ou contrato contínuo",
      },
    },
  ],
  id: "br-motorcycle-couriers",
  languages: ["pt"],
  name: { en: "Motorcycle couriers", pt: "Motoboys: curso de motofretista" },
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
  proof: { keepFor: [silent(LEI_12009, CONTRAN_1020)], keeps: [silent(LEI_12009)] },
  subject: "motorcycleCouriers",
  texts: [LEI_12009, CONTRAN_1020, SENATRAN_923, CLT],
  who: {
    from: [law("art. 1º e 2º"), law("art. 2º, III"), law("art. 7º")],
    words: {
      en: "Every company whose people deliver by motorcycle, a bakery or a pharmacy too. A government order that dropped this course in 2026 has lapsed, so the law asks for it again.",
      pt: "Toda empresa que entrega de moto, padaria e farmácia também. A medida provisória que tinha tirado esse curso em 2026 perdeu a validade, e a lei voltou a pedir.",
    },
  },
});
