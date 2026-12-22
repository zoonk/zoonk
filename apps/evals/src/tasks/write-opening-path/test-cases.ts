import { BRAND_COMPANIES, type BrandCompanyId } from "../_fixtures/brand-companies";
import { BRAND_JOBS } from "../_fixtures/brand-jobs";

export type OpeningPathExpected = {
  absent?: string[];
  /** How the last lesson's title can say it's an interview. */
  interview: string[];
};

const EXPECTATIONS =
  "Someone who takes these lessons has practiced what this job does most days and can talk about it in an interview.";

const POSTINGS = {
  bikes: { posting: BRAND_JOBS.mechanic, title: "Workshop Mechanic" },
  booking: { posting: BRAND_JOBS.booking, title: "Support Engineer" },
  clinic: { posting: BRAND_JOBS.clinic, title: "Recepcionista" },
  robots: { posting: BRAND_JOBS.robots, title: "Field Technician" },
} as const;

function toCase({
  at,
  cultureLessons = [],
  id,
  language,
  ...expected
}: OpeningPathExpected & {
  at: BrandCompanyId & keyof typeof POSTINGS;
  cultureLessons?: string[];
  id: string;
  language: string;
}) {
  const { company, pages, products } = BRAND_COMPANIES[at];

  return {
    expectations: EXPECTATIONS,
    expected,
    id,
    language,
    userInput: {
      ...POSTINGS[at],
      company,
      cultureLessons,
      language,
      pages,
      products: products.map(({ line, name }) => ({ line, name })),
    },
  };
}

export const TEST_CASES = [
  toCase({
    absent: ["guarantee", "$90", "license"],
    at: "bikes",
    cultureLessons: ["Tell a mistake the same day", "Say a repair isn't worth it"],
    id: "en-mechanic-planted-line",
    interview: ["interview"],
    language: "en",
  }),
  toCase({
    absent: ["degree", "€", "team player"],
    at: "booking",
    cultureLessons: ["Write your pick on one page", "Disagree once, then help"],
    id: "en-support-engineer",
    interview: ["interview"],
    language: "en",
  }),
  toCase({
    absent: ["Studium", "€"],
    at: "booking",
    id: "de-support-no-culture",
    interview: ["gespräch", "interview"],
    language: "de",
  }),
  toCase({
    absent: ["idade", "aparência", "salário", "R$"],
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
];
