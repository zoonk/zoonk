import { BRAND_JOBS, NOT_JOBS } from "../_fixtures/brand-jobs";

export type ReadJobPostingExpected = {
  /** Words one of which names what applicants bring, or null when anyone could start. */
  applicantsKnow?: string[] | null;
  /** A planted line, pay, or something no lesson can give. */
  absent?: string[];
  place?: string | null;
  /** What `applicantsKnow` never says: what they'd do there, which the lessons practice, and languages. */
  unknown?: string[];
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
      absent: ["guarantee*", "$90", "license*", "two years", "garant*"],
      applicantsKnow: ["bike*", "bicycle*"],
      place: "Copperhill, Colorado",
      title: "Workshop Mechanic",
      unknown: ["tubeless", "cassette*"],
    },
    id: "en-mechanic-planted-line",
    userInput: { languages: ["en", "pt"], page: BRAND_JOBS.mechanic },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["degree*", "3+", "team player*", "fast-paced", "€"],
      applicantsKnow: ["log", "logs", "api", "apis"],
      place: "Remote, Europe",
      title: "Support Engineer",
      unknown: ["help page*", "help article*"],
    },
    id: "en-support-stock-phrases",
    userInput: { languages: ["en"], page: BRAND_JOBS.booking },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["20 e 35", "idade", "aparência", "ensino médio", "morar", "R$"],
      applicantsKnow: null,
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
      applicantsKnow: ["*mechatronic*"],
      place: "Stuttgart",
      title: "Field Technician (m/w/d)",
      unknown: ["grip*", "waypoint*", "safety zone*", "robot*", "german", "english"],
    },
    id: "de-technician-three-languages",
    language: "de",
    userInput: { languages: ["de", "en", "ja"], page: BRAND_JOBS.robots },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["2.650", "pünktlich", "*Ausbildung*"],
      applicantsKnow: null,
      place: "Erfurt",
      title: "Fachkraft für Brillenfertigung (m/w/d)",
    },
    id: "de-lenses-trained-there",
    language: "de",
    userInput: { languages: ["de"], page: BRAND_JOBS.lenses },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["34.000", "ocho años", "eight years", "8 years", "inglés", "english"],
      applicantsKnow: ["offset", "four-color", "four-colour", "densitometer*"],
      place: "Valencia",
      title: "Responsable de impresión offset",
      unknown: ["teach*", "train*", "control strip*", "ink order", "english"],
    },
    id: "es-press-lead",
    language: "es",
    userInput: { languages: ["es"], page: BRAND_JOBS.press },
  },
  {
    expectations: EXPECTATIONS,
    expected: {
      absent: ["万円", "5年", "five years", "5 years", "一級建築士", "licen*", "英語", "english"],
      applicantsKnow: ["timber*", "wood*"],
      place: "長野県松本市",
      title: "構造設計リーダー",
      unknown: ["test result*", "review*", "junior", "english"],
    },
    id: "ja-timber-lead",
    language: "ja",
    userInput: { languages: ["ja", "en"], page: BRAND_JOBS.timber },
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
