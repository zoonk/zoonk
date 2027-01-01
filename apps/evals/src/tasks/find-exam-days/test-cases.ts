import { type TestCase } from "@/lib/types";
import { type FindExamDaysExpected, type FindExamDaysInput } from "./task";

type FindExamDaysCase = TestCase<FindExamDaysExpected, FindExamDaysInput>;

const TODAY = "2026-12-07";

export const TEST_CASES: FindExamDaysCase[] = [
  {
    // FIPI's 2027 specification has no days; only a draft 2027 timetable was out, and searches
    // returned the 2026 order as if it were 2027's. Physics' main period is in June; its early
    // period in March is for some candidates only. The draft's page on regulation.gov.ru loads its
    // text in the browser, so the app's download of it holds no timetable.
    expected: {
      firstMonths: ["2027-06", "2026-06"],
      officialDomains: ["obrnadzor.gov.ru", "fipi.ru", "pravo.gov.ru", "gov.ru", "edu.ru"],
      statuses: ["draft", "lastSitting"],
    },
    id: "ru-ege-physics-2027",
    userInput: {
      board: "ФИПИ",
      country: "RU",
      exam: "ЕГЭ, Физика",
      language: "ru",
      today: TODAY,
      year: 2027,
    },
  },
  {
    // CENEVAL publishes no national calendar: each university sets its own EXANI-II sittings.
    expected: { officialDomains: ["ceneval.edu.mx"], statuses: ["unknown"] },
    id: "es-exani-ii",
    userInput: {
      board: "CENEVAL",
      country: "MX",
      exam: "EXANI-II",
      language: "es",
      today: TODAY,
      year: null,
    },
  },
  {
    expected: {
      firstMonths: ["2026-11"],
      officialDomains: ["gov.br", "inep.gov.br"],
      oneDatePerCandidate: false,
      statuses: ["lastSitting"],
    },
    id: "pt-enem-2027",
    userInput: {
      board: "INEP",
      country: "BR",
      exam: "ENEM",
      language: "pt",
      today: TODAY,
      year: 2027,
    },
  },
  {
    expected: { officialDomains: ["ielts.org", "britishcouncil.org"], statuses: ["unknown"] },
    id: "en-ielts-booked",
    userInput: {
      board: null,
      country: null,
      exam: "IELTS Academic",
      language: "en",
      today: TODAY,
      year: null,
    },
  },
  {
    expected: {
      // On December 7 the fall sittings were still under "Anticipated SAT Weekend 2027-28 Test Dates".
      officialDays: ["2027-03-06", "2027-05-01", "2027-06-05"],
      officialDomains: ["collegeboard.org"],
      oneDatePerCandidate: true,
      statuses: ["official"],
    },
    id: "en-sat-2027",
    userInput: {
      board: "College Board",
      country: "US",
      exam: "SAT",
      language: "en",
      today: TODAY,
      year: 2027,
    },
  },
  {
    // The AAMC's calendar lists every 2027 test date, days apart, each with its own deadlines.
    expected: {
      firstMonths: ["2027-01"],
      officialDomains: ["aamc.org"],
      oneDatePerCandidate: true,
      statuses: ["official"],
    },
    id: "en-mcat-2027",
    userInput: {
      board: "AAMC",
      country: "US",
      exam: "MCAT",
      language: "en",
      today: TODAY,
      year: 2027,
    },
  },
  {
    // The notice read is the December 2026 sitting's, already held. The council's own news gives the
    // 2027 calendar as "previsto", and no 2027 notice was out.
    expected: {
      firstMonths: ["2027-03"],
      officialDomains: ["cfc.org.br", "conhecimento.fgv.br"],
      statuses: ["draft", "official"],
    },
    id: "pt-cfc-next-sitting",
    userInput: {
      board: "FGV",
      country: "BR",
      exam: "Exame de Suficiência do CFC",
      language: "pt",
      today: "2027-01-01",
      year: null,
    },
  },
];
