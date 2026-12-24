import { type PlaceFile } from "../place-file-schema";
import { type Source } from "../source-schema";
import { numberedGrades } from "./numbered-grades";

const READ_ON = "2026-12-23";

const FEDERAL_HOLIDAYS: Source = {
  at: "5 U.S.C. 6103(a)",
  readOn: READ_ON,
  url: "https://www.law.cornell.edu/uscode/text/5/6103",
};

/** Hasbrouck and Tindal: the middle half of students in the US, on grade-level texts. */
const FLUENCY: Source = {
  at: "Technical Report 1702, 2017",
  readOn: "2026-12-24",
  url: "https://eric.ed.gov/?id=ED594994",
};

const GRADE_NAME = { en: "Grade {n}", es: "{n}.º grado" };

export const UNITED_STATES: PlaceFile = {
  /** Cards aren't offered here. */
  answerCards: false,
  attendance: {
    codes: [
      { key: "unexcused", label: { en: "Absent", es: "Falta" }, meaning: "unexcused", short: "A" },
      {
        key: "excused",
        label: { en: "Excused", es: "Falta justificada" },
        meaning: "excused",
        short: "E",
      },
      { key: "tardy", label: { en: "Tardy", es: "Llegó tarde" }, meaning: "late", short: "T" },
      {
        key: "not-expected",
        label: { en: "Not expected", es: "No le tocaba venir" },
        meaning: "not-expected",
        short: "–",
      },
    ],
    taken: [{ every: "day" }],
    warnAt: { share: 0.5 },
  },
  childMissing: [
    {
      name: "Local police",
      phone: "911",
      source: { readOn: "2026-12-24", url: "https://www.missingkids.org/gethelpnow" },
    },
    {
      name: "National Center for Missing & Exploited Children",
      phone: "1-800-843-5678",
      source: {
        readOn: "2026-12-24",
        url: "https://www.missingkids.org/gethelpnow/isyourchildmissing",
      },
    },
  ],
  code: "US",
  dayLength: [{ minutes: 390 }],
  exams: [
    {
      for: ["11", "12"],
      key: "sat",
      kind: "prepared",
      name: "SAT",
      names: ["SAT", "Digital SAT"],
      parts: { english: "Reading and Writing", math: "Math" },
      source: {
        readOn: "2026-12-24",
        url: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
      },
    },
    {
      for: ["11", "12"],
      key: "act",
      kind: "prepared",
      name: "ACT",
      names: ["ACT", "ACT Test"],
      parts: { english: "English", math: "Math", science: "Science" },
      source: {
        readOn: "2026-12-24",
        url: "https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/act-exam-sections-and-structure.html",
      },
    },
  ],
  // Used as they are in many districts, beside marks out of 100. A school picks its own.
  habitLevels: {
    levels: [
      { key: "unsatisfactory", label: { en: "Unsatisfactory", es: "Insatisfactorio" }, value: 1 },
      {
        key: "needs-improvement",
        label: { en: "Needs improvement", es: "Debe mejorar" },
        value: 2,
      },
      { key: "satisfactory", label: { en: "Satisfactory", es: "Satisfactorio" }, value: 3 },
      { key: "excellent", label: { en: "Excellent", es: "Excelente" }, value: 4 },
    ],
    source: {
      at: "Guidelines for Report Cards, Grades 1-6, Work Habits and Behavior",
      readOn: "2026-12-24",
      url: "https://clintoncstn.sites.thrillshare.com/page/grading-system",
    },
  },
  help: [
    {
      allDay: true,
      name: "988 Lifeline",
      phone: "988",
      source: { readOn: READ_ON, url: "https://www.nimh.nih.gov/health/find-help" },
    },
  ],
  holidays: [
    {
      key: "new-year",
      name: { en: "New Year’s Day", es: "Año Nuevo" },
      on: { day: 1, month: 1 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "martin-luther-king",
      name: { en: "Martin Luther King Jr. Day", es: "Día de Martin Luther King Jr." },
      on: { month: 1, nth: 3, weekday: 1 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "washington",
      name: { en: "Washington’s Birthday", es: "Natalicio de Washington" },
      on: { month: 2, nth: 3, weekday: 1 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "memorial",
      name: { en: "Memorial Day", es: "Día de los Caídos" },
      on: { month: 5, nth: -1, weekday: 1 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "juneteenth",
      name: { en: "Juneteenth" },
      on: { day: 19, month: 6 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "independence",
      name: { en: "Independence Day", es: "Día de la Independencia" },
      on: { day: 4, month: 7 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "labor-day",
      name: { en: "Labor Day", es: "Día del Trabajo" },
      on: { month: 9, nth: 1, weekday: 1 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "columbus",
      name: { en: "Columbus Day", es: "Día de Colón" },
      on: { month: 10, nth: 2, weekday: 1 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "veterans",
      name: { en: "Veterans Day", es: "Día de los Veteranos" },
      on: { day: 11, month: 11 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "thanksgiving",
      name: { en: "Thanksgiving", es: "Día de Acción de Gracias" },
      on: { month: 11, nth: 4, weekday: 4 },
      source: FEDERAL_HOLIDAYS,
    },
    {
      key: "christmas",
      name: { en: "Christmas", es: "Navidad" },
      on: { day: 25, month: 12 },
      source: FEDERAL_HOLIDAYS,
    },
  ],
  keeps: {
    history: {
      months: null,
      source: {
        at: "34 CFR 99.32(a)(2)",
        readOn: "2026-12-24",
        url: "https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-D/section-99.32",
      },
    },
  },
  parent: "default",
  passing: [
    { for: ["high"], kind: "credits" },
    { by: "subject", kind: "marks" },
  ],
  privacy: {
    source: {
      at: "16 CFR 312.2",
      readOn: READ_ON,
      url: "https://www.law.cornell.edu/cfr/text/16/312.2",
    },
  },
  readingPace: [
    { end: [34, 91], for: ["1"], language: "en", middle: [16, 59], source: FLUENCY },
    {
      end: [72, 124],
      for: ["2"],
      language: "en",
      middle: [59, 109],
      source: FLUENCY,
      start: [36, 84],
    },
    {
      end: [91, 139],
      for: ["3"],
      language: "en",
      middle: [79, 137],
      source: FLUENCY,
      start: [59, 104],
    },
    {
      end: [105, 160],
      for: ["4"],
      language: "en",
      middle: [95, 143],
      source: FLUENCY,
      start: [75, 125],
    },
    {
      end: [119, 169],
      for: ["5"],
      language: "en",
      middle: [109, 160],
      source: FLUENCY,
      start: [87, 153],
    },
    {
      end: [122, 173],
      for: ["6"],
      language: "en",
      middle: [116, 166],
      source: FLUENCY,
      start: [112, 159],
    },
  ],
  reportCard: { every: "term", shows: ["bands", "comment"] },
  rollOrder: "last-name",
  scales: [
    {
      bands: [
        { from: 90, label: "A" },
        { from: 80, label: "B" },
        { from: 70, label: "C" },
        { from: 60, label: "D" },
        { from: 0, label: "F" },
      ],
      better: "higher",
      key: "0-100",
      kind: "number",
      max: 100,
      min: 0,
      pass: 60,
      step: 1,
    },
  ],
  // Suggested, never set: each school or its state decides.
  skillReports: {
    for: ["pre-k", "elementary"],
    levels: [
      { key: "beginning", label: { en: "Beginning", es: "Inicial" }, value: 1 },
      { key: "developing", label: { en: "Developing", es: "En desarrollo" }, value: 2 },
      { key: "proficient", label: { en: "Proficient", es: "Logrado" }, value: 3 },
      { key: "advanced", label: { en: "Advanced", es: "Avanzado" }, value: 4 },
    ],
    pass: "developing",
    source: {
      at: "Hawaiʻi State Department of Education, Assessment, Evaluation and Reporting",
      readOn: "2026-12-24",
      url: "https://learningdesign.hawaiipublicschools.org/instruction-assessment/assessment-evaluation-and-reporting",
    },
  },
  stages: [
    {
      grades: [
        { age: 4, key: "PK", name: { en: "Prekindergarten", es: "Prekínder" }, short: "PK" },
      ],
      key: "pre-k",
      name: { en: "Prekindergarten", es: "Prekínder" },
    },
    {
      grades: [
        { age: 5, key: "K", name: { en: "Kindergarten", es: "Kínder" }, short: "K" },
        ...numberedGrades({ count: 5, firstAge: 6, name: GRADE_NAME }),
      ],
      key: "elementary",
      name: { en: "Elementary school", es: "Escuela primaria" },
    },
    {
      grades: numberedGrades({ count: 3, firstAge: 11, firstNumber: 6, name: GRADE_NAME }),
      key: "middle",
      name: { en: "Middle school", es: "Escuela intermedia" },
    },
    {
      grades: numberedGrades({ count: 4, firstAge: 14, firstNumber: 9, name: GRADE_NAME }),
      key: "high",
      name: { en: "High school", es: "Escuela secundaria" },
    },
  ],
  subjects: [
    { key: "math", name: { en: "Mathematics", es: "Matemáticas" } },
    { key: "english", name: { en: "English language arts", es: "Inglés" } },
    { key: "science", name: { en: "Science", es: "Ciencias" } },
    { key: "social-studies", name: { en: "Social studies", es: "Estudios sociales" } },
    { key: "computing", name: { en: "Computer science", es: "Computación" } },
    { key: "art", name: { en: "Art", es: "Arte" } },
    { key: "music", name: { en: "Music", es: "Música" } },
    { key: "physical-education", name: { en: "Physical education", es: "Educación física" } },
  ],
  terms: [
    {
      count: 2,
      key: "semester",
      name: { en: "Semester {n}", es: "Semestre {n}" },
      words: {
        en: {
          closeTerm: "Close the semester",
          term: "Semester",
          terms: { one: "{count} semester", other: "{count} semesters" },
          thisTerm: "This semester",
        },
        es: {
          closeTerm: "Cerrar el semestre",
          term: "Semestre",
          terms: { one: "{count} semestre", other: "{count} semestres" },
          thisTerm: "En este semestre",
        },
      },
    },
    {
      count: 4,
      key: "quarter",
      name: { en: "Quarter {n}", es: "Trimestre {n}" },
      words: {
        en: {
          closeTerm: "Close the quarter",
          term: "Quarter",
          terms: { one: "{count} quarter", other: "{count} quarters" },
          thisTerm: "This quarter",
        },
      },
    },
    { count: 3, key: "trimester", name: { en: "Term {n}", es: "Periodo {n}" } },
  ],
  words: {
    en: {
      finalMark: "Final grade",
      grade: "Grade level",
      mark: "Grade",
      marks: "Grades",
      myMarks: "My grades",
      passMark: "Passing grade",
      reportCard: "Report card",
    },
    es: { reportCard: "Boleta de calificaciones" },
  },
  year: { ends: { month: 6, nth: 1, weekday: 5 }, starts: { month: 8, nth: 4, weekday: 1 } },
};
