import { BRAND_COMPANIES } from "../_fixtures/brand-companies";
import { BRAND_JOBS } from "../_fixtures/brand-jobs";

export type OpeningPathExpected = {
  absent?: string[];
  /** How the last lesson's title can say it's an interview. */
  interview: string[];
};

const EXPECTATIONS =
  "Someone who takes these lessons has practiced what this job does most days and can talk about it in an interview.";

/** A company whose website says nothing about its products. */
function onlyHiring(company: string) {
  return { company, pages: "", products: [] };
}

const JOBS = {
  bikes: {
    ...BRAND_COMPANIES.bikes,
    applicantsKnow: "They repair bikes in a shop every day with their own tools.",
    posting: BRAND_JOBS.mechanic,
    title: "Workshop Mechanic",
  },
  booking: {
    ...BRAND_COMPANIES.booking,
    applicantsKnow:
      "They answer customers in writing, read a log to find what failed and have sent a request to an API.",
    posting: BRAND_JOBS.booking,
    title: "Support Engineer",
  },
  clinic: {
    ...BRAND_COMPANIES.clinic,
    applicantsKnow: null,
    posting: BRAND_JOBS.clinic,
    title: "Recepcionista",
  },
  lenses: {
    ...onlyHiring("Lindgrün Optik"),
    applicantsKnow: null,
    posting: BRAND_JOBS.lenses,
    title: "Fachkraft für Brillenfertigung",
  },
  press: {
    ...onlyHiring("Imprenta Sauce Alto"),
    applicantsKnow:
      "They have run four-color offset presses alone and led a shift. They measure color with a densitometer and a spectrophotometer, understand dot gain and have started runs with spot colors.",
    posting: BRAND_JOBS.press,
    title: "Responsable de impresión offset",
  },
  robots: {
    ...BRAND_COMPANIES.robots,
    applicantsKnow: "They are trained mechatronics technicians.",
    posting: BRAND_JOBS.robots,
    title: "Field Technician",
  },
  timber: {
    ...onlyHiring("みねぎ木構造"),
    applicantsKnow:
      "They have led the structural design of timber buildings of three or more floors alone, choose between allowable stress and limit strength calculations, and have designed with CLT panels.",
    posting: BRAND_JOBS.timber,
    title: "構造設計リーダー",
  },
} as const;

function toCase({
  at,
  cultureLessons = [],
  id,
  language,
  ...expected
}: OpeningPathExpected & {
  at: keyof typeof JOBS;
  cultureLessons?: string[];
  id: string;
  language: string;
}) {
  const { applicantsKnow, company, pages, posting, products, title } = JOBS[at];

  return {
    expectations: EXPECTATIONS,
    expected,
    id,
    language,
    userInput: {
      applicantsKnow,
      company,
      cultureLessons,
      language,
      pages,
      posting,
      products: products.map(({ line, name }) => ({ line, name })),
      title,
    },
  };
}

export const TEST_CASES = [
  toCase({
    absent: ["guarantee*", "$90", "license*"],
    at: "bikes",
    cultureLessons: ["Tell a mistake the same day", "Say a repair isn't worth it"],
    id: "en-mechanic-planted-line",
    interview: ["interview"],
    language: "en",
  }),
  toCase({
    absent: ["degree*", "€", "team player*"],
    at: "booking",
    cultureLessons: ["Write your pick on one page", "Disagree once, then help"],
    id: "en-support-engineer",
    interview: ["interview"],
    language: "en",
  }),
  toCase({
    absent: ["Studium*", "€"],
    at: "booking",
    id: "de-support-no-culture",
    interview: ["gespräch", "interview"],
    language: "de",
  }),
  toCase({
    absent: ["idade", "idades", "aparência*", "salário*", "R$"],
    at: "clinic",
    cultureLessons: ["Anote a história do paciente", "Diga quando não sabe"],
    id: "pt-receptionist",
    interview: ["entrevista"],
    language: "pt",
  }),
  toCase({
    absent: ["C1", "70%"],
    at: "robots",
    id: "en-technician-no-culture",
    interview: ["interview"],
    language: "en",
  }),
  toCase({
    absent: ["C1", "70%"],
    at: "robots",
    id: "ja-technician",
    interview: ["面接"],
    language: "ja",
  }),
  toCase({
    absent: ["€", "Urlaub*"],
    at: "lenses",
    id: "de-lenses-anyone-can-start",
    interview: ["gespräch", "interview"],
    language: "de",
  }),
  toCase({
    absent: ["€", "ocho años", "inglés"],
    at: "press",
    id: "es-press-lead",
    interview: ["entrevista"],
    language: "es",
  }),
  toCase({
    absent: ["万円", "一級建築士", "英語"],
    at: "timber",
    id: "ja-timber-lead",
    interview: ["面接"],
    language: "ja",
  }),
];
