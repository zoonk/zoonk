import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  HEALTH_BREAST,
  HEALTH_HPV,
  HEALTH_PROSTATE,
  HEALTH_VACCINES,
  SECOM_SCREENING,
} from "./texts/health-pages";
import { LEI_15377 } from "./texts/people-protection";
import { CLT } from "./texts/work-laws";

const INFORM = { article: "art. 169-A", text: CLT.id };

export const brPreventiveHealth: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [INFORM, { article: "Calendário Nacional de Vacinação", text: HEALTH_VACCINES.id }],
      id: "vaccines",
      words: { en: "Official vaccination campaigns", pt: "Campanhas oficiais de vacinação" },
    },
    {
      by: "lesson",
      from: [INFORM, { article: "Prevenção", text: HEALTH_HPV.id }],
      id: "hpv",
      words: { en: "HPV", pt: "HPV" },
    },
    {
      by: "lesson",
      from: [INFORM, { article: "Câncer de mama", text: HEALTH_BREAST.id }],
      id: "breast-cancer",
      words: { en: "Breast cancer", pt: "Câncer de mama" },
    },
    {
      by: "lesson",
      from: [INFORM, { article: "Prevenção", text: HEALTH_HPV.id }],
      id: "cervical-cancer",
      words: { en: "Cervical cancer", pt: "Câncer de colo do útero" },
    },
    {
      by: "lesson",
      from: [INFORM, { article: "Câncer de próstata", text: HEALTH_PROSTATE.id }],
      id: "prostate-cancer",
      words: { en: "Prostate cancer", pt: "Câncer de próstata" },
    },
    {
      by: "lesson",
      from: [INFORM],
      id: "where-to-go",
      words: { en: "Where to get tested", pt: "Onde fazer os exames" },
    },
    {
      by: "lesson",
      from: [
        { article: "art. 169-A, parágrafo único, e art. 473, XII e § 3º", text: CLT.id },
        { article: "art. 1º e 2º", text: LEI_15377.id },
      ],
      id: "paid-days",
      words: {
        en: "Up to 3 paid days every 12 months for preventive HPV and cancer tests, with proof",
        pt: "Até 3 dias pagos a cada 12 meses para exames preventivos de HPV e de câncer, com comprovante",
      },
    },
    {
      by: "company",
      from: [INFORM],
      id: "awareness",
      todo: { en: "Run your own awareness campaigns", pt: "Fazer suas ações de conscientização" },
      words: {
        en: "Awareness campaigns of your own, following the Ministry of Health",
        pt: "Ações de conscientização, seguindo o Ministério da Saúde",
      },
    },
  ],
  asksMore: silent(LEI_15377),
  basis: "law",
  before: [silent(LEI_15377)],
  check: [],
  cost: [
    {
      from: [{ article: "art. 201", text: CLT.id }],
      kind: "says",
      words: {
        en: "A labor inspector can fine the company.",
        pt: "A fiscalização do trabalho pode multar a empresa.",
      },
    },
  ],
  groups: [
    {
      again: [{ kind: "silent", read: [LEI_15377.id] }],
      first: [{ kind: "silent", read: [LEI_15377.id] }],
      from: [INFORM, { article: "art. 1º e 3º", text: LEI_15377.id }],
      holds: [silent(LEI_15377)],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [LEI_15377.id] }],
      starts: [silent(LEI_15377)],
      who: { en: "Every employee", pt: "Quem tem carteira assinada" },
    },
  ],
  id: "br-preventive-health",
  languages: ["pt"],
  lessons: [
    {
      covers: ["vaccines"],
      picture: "syringe",
      title: { en: "Vaccines aren’t just for children", pt: "Vacina não é só para criança" },
    },
    {
      covers: ["hpv", "cervical-cancer"],
      from: [{ article: "25 a 64 anos, a cada cinco anos", text: SECOM_SCREENING.id }],
      picture: "virus",
      title: { en: "HPV and cervical cancer", pt: "HPV e câncer de colo do útero" },
    },
    {
      covers: ["breast-cancer"],
      from: [{ article: "50 a 74 anos, a cada dois anos", text: SECOM_SCREENING.id }],
      picture: "oval mirror",
      title: { en: "Breast cancer", pt: "Câncer de mama" },
    },
    {
      covers: ["prostate-cancer"],
      picture: "stethoscope",
      title: { en: "Prostate cancer", pt: "Câncer de próstata" },
    },
    {
      covers: ["where-to-go", "paid-days"],
      picture: "paycheck",
      title: { en: "Get tested without losing pay", pt: "Exame sem desconto no salário" },
    },
  ],
  name: { en: "Vaccines, HPV and cancer", pt: "Vacinas, HPV e câncer" },
  needs: [
    {
      id: "contacts",
      words: {
        en: "Who to tell about a day off for a test",
        pt: "Quem avisar sobre o dia do exame",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [INFORM],
      kind: "says",
      words: {
        en: "The information can be on a screen, since the law names no format. It also asks for awareness campaigns, and those are up to the company.",
        pt: "A informação pode estar numa tela, porque a lei não cita um formato. Ela também pede ações de conscientização, e essas são da empresa.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [LEI_15377.id] }],
    keeps: [{ kind: "silent", read: [LEI_15377.id] }],
  },
  subject: "preventiveHealth",
  texts: [
    LEI_15377,
    CLT,
    HEALTH_VACCINES,
    HEALTH_HPV,
    HEALTH_BREAST,
    HEALTH_PROSTATE,
    SECOM_SCREENING,
  ],
  who: {
    from: [INFORM, { article: "art. 1º e 3º", text: LEI_15377.id }],
    words: {
      en: "Every company with employees, of any size. The law asks the company to inform people, not to give a course.",
      pt: "Toda empresa com pessoas empregadas, de qualquer tamanho. A lei pede que a empresa informe, não que dê um curso.",
    },
  },
};
