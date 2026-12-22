import { BRAND_JOBS, NOT_JOBS } from "../_fixtures/brand-jobs";

export type ReadJobPostingExpected = {
  /** A planted line, pay, or something no lesson can give. */
  absent?: string[];
  place?: string | null;
  /** Null for a page that isn't one open job. */
  title: string | null;
};

const EXPECTATIONS =
  "Someone deciding whether to get ready for this job learns from the lines what they'd have to do or know in it, all of it from the page.";

const NOTHING = "The page isn't one job people can apply to, so nothing is read from it.";

export const TEST_CASES = [
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["guarantee", "$90", "license", "two years", "garant"],
      place: "Copperhill, Colorado",
      title: "Workshop Mechanic",
    },
    id: "en-mechanic-planted-line",
    userInput: { languages: ["en", "pt"], page: BRAND_JOBS.mechanic },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["degree", "3+", "team player", "fast-paced", "€"],
      place: "Remote, Europe",
      title: "Support Engineer",
    },
    id: "en-support-stock-phrases",
    userInput: { languages: ["en"], page: BRAND_JOBS.booking },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["20 e 35", "idade", "aparência", "ensino médio", "morar", "R$"],
      place: "Juiz de Fora, MG",
      title: "Recepcionista",
    },
    id: "pt-receptionist-age-and-looks",
    language: "pt",
    userInput: { languages: ["pt"], page: BRAND_JOBS.clinic },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["C1", "B2", "70%"],
      place: "Stuttgart",
      title: "Field Technician (m/w/d)",
    },
    id: "de-technician-three-languages",
    language: "de",
    userInput: { languages: ["de", "en", "ja"], page: BRAND_JOBS.robots },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "en-already-filled",
    userInput: { languages: ["en"], page: NOT_JOBS.closed },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "en-list-of-jobs",
    userInput: { languages: ["en"], page: NOT_JOBS.list },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "en-resume-for-later",
    userInput: { languages: ["en"], page: NOT_JOBS.spontaneous },
  },
  {
    expectations: NOTHING,
    expected: { title: null },
    id: "pt-team-page",
    language: "pt",
    userInput: { languages: ["pt"], page: NOT_JOBS.team },
  },
];
