import { type PlaceFile } from "../place-file-schema";
import { type NumberScale } from "../place-schema";
import { type Source } from "../source-schema";

const READ_ON = "2026-12-23";
const KINDERGARTEN_TO_12 = ["elementary", "middle", "high"];

function educationCode(section: string, at?: string): Source {
  return {
    at: `Tex. Educ. Code ${section}${at ?? ""}`,
    readOn: READ_ON,
    url: `https://texas.public.law/statutes/tex._educ._code_section_${section}`,
  };
}

const CREDIT: Source = {
  at: "19 TAC 74.26(c)",
  readOn: READ_ON,
  url: "https://www.law.cornell.edu/regulations/texas/19-Tex-Admin-Code-SS-74-26",
};

const HUNDRED_POINTS: Omit<NumberScale, "key"> = {
  bands: [
    { from: 90, label: "A" },
    { from: 80, label: "B" },
    { from: 70, label: "C" },
    { from: 0, label: "F" },
  ],
  better: "higher",
  kind: "number",
  max: 100,
  min: 0,
  pass: 70,
  step: 1,
};

export const TEXAS: PlaceFile = {
  attendance: {
    codes: [
      { key: "unexcused", label: { en: "Absent", es: "Falta" }, meaning: "unexcused", short: "A" },
      {
        key: "excused",
        label: { en: "Excused", es: "Falta justificada" },
        meaning: "excused",
        short: "E",
        source: educationCode("25.087", "(a)"),
      },
      {
        key: "holy-day",
        label: { en: "Religious holy day", es: "Día religioso" },
        meaning: "excused",
        short: "H",
        source: educationCode("25.087", "(b)(1)(A)"),
      },
      {
        key: "court",
        label: { en: "Court", es: "Cita en la corte" },
        meaning: "excused",
        short: "C",
        source: educationCode("25.087", "(b)(1)(B)"),
      },
      {
        key: "health-appointment",
        label: { en: "Health appointment, back the same day", es: "Cita médica, regresó ese día" },
        meaning: "excused",
        short: "D",
        source: educationCode("25.087", "(b)(2)"),
      },
      {
        key: "serious-illness",
        label: {
          en: "Serious illness, with a doctor’s note",
          es: "Enfermedad grave, con nota médica",
        },
        leftOut: true,
        meaning: "excused",
        short: "S",
        source: educationCode("25.092", "(a-3)"),
      },
      {
        key: "military-family",
        label: { en: "Military family visit", es: "Visita de familia militar" },
        meaning: "excused",
        short: "M",
        source: educationCode("25.087", "(b-4)"),
      },
      { key: "tardy", label: { en: "Tardy", es: "Llegó tarde" }, meaning: "late", short: "T" },
      {
        key: "not-expected",
        label: { en: "Not expected", es: "No le tocaba venir" },
        meaning: "not-expected",
        short: "N",
      },
    ],
    minimums: [
      {
        for: KINDERGARTEN_TO_12,
        over: "subject",
        planFrom: 0.75,
        share: 0.9,
        source: educationCode("25.092", "(a), (a-1)"),
      },
    ],
    taken: [{ every: "day" }],
    warnAt: { share: 0.5 },
  },
  code: "US-TX",
  curricula: [
    { framework: "6ff97fd8-48a5-5595-af46-f728bcf2ac79", subjects: ["math"] },
    { framework: "a92276a4-c6a9-500b-ba92-ed9cdba59542", subjects: ["english"] },
    { framework: "353e4b31-ed95-55b4-aaad-b6442a299058", subjects: ["science"] },
    { framework: "91016c5b-6797-588e-ac04-172dad283c46", subjects: ["social-studies"] },
  ],
  dayLength: [{ minutes: 420 }],
  diary: {
    certifies: {
      en: "I certify that this attendance is true and correct to the best of my knowledge, and was recorded in accordance with the laws and regulations on student attendance accounting.",
      es: "Certifico que esta asistencia es verdadera y correcta según mi leal saber y entender, y que se registró conforme a las leyes y normas sobre el control de la asistencia de los estudiantes.",
    },
    here: ["•"],
    signs: ["teacher"],
    source: {
      at: "Student Attendance Accounting Handbook 2026–2027, 3.6",
      readOn: "2026-12-24",
      url: "https://tea.texas.gov/data-reports/financial-compliance/saah/saah-2627-adopted.pdf",
    },
  },
  minimums: [{ amount: 75_600, source: educationCode("25.081", "(a)"), unit: "minutes" }],
  name: "Texas",
  parent: "US",
  passing: [
    {
      for: ["high"],
      graduate: 22,
      kind: "credits",
      parts: true,
      source: {
        at: "19 TAC 74.12(a), 74.26(d)",
        readOn: READ_ON,
        url: "https://www.law.cornell.edu/regulations/texas/19-Tex-Admin-Code-SS-74-12",
      },
    },
    { by: "subject", kind: "marks", source: educationCode("28.021", "(a), (c)") },
  ],
  reportCard: {
    every: "term",
    shows: ["bands", "comment"],
    source: educationCode("28.022", "(a)(2)"),
  },
  scales: [
    { ...HUNDRED_POINTS, for: ["high"], key: "credit", source: CREDIT },
    { ...HUNDRED_POINTS, key: "0-100" },
  ],
  timeZone: "America/Chicago",
  year: {
    ends: { month: 5, nth: -1, weekday: 5 },
    source: educationCode("25.0811", "(a)"),
    starts: { month: 8, nth: 4, weekday: 1 },
  },
};
