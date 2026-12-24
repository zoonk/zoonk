import { numberedGrades } from "../places/files/numbered-grades";
import { type PlaceFile } from "../places/place-file-schema";
import { type SchoolChanges } from "../places/place-schema";

const LAW = { at: "Schools Act, 9", readOn: "2026-12-23", url: "https://example.com/schools-act" };

/** Everything unusual at once: if this needs a change in code, the place's shape is wrong. */
export const VELDORA: PlaceFile = {
  ai: [{ for: ["1", "2", "3"], most: "off", source: LAW }],
  areas: [
    { key: "nature", name: { en: "Nature" } },
    { key: "people", name: { en: "People" } },
  ],
  attendance: {
    codes: [
      { key: "gone", label: { en: "Gone" }, meaning: "unexcused", short: "0" },
      { key: "told", label: { en: "Gone, we were told" }, meaning: "excused", short: "1" },
      { key: "harvest", label: { en: "Harvest" }, leftOut: true, meaning: "excused", short: "2" },
      { key: "slow", label: { en: "Slow ferry" }, meaning: "late", short: "3" },
      { key: "home", label: { en: "Home day" }, meaning: "not-expected", short: "4" },
    ],
    minimums: [{ over: "year", planFrom: 0.7, share: 0.8, source: LAW }],
    taken: [{ every: "session", sessionsADay: 2 }],
    warnAt: { share: 0.5 },
  },
  code: "ZZ",
  holidays: [
    { key: "tide", name: { en: "High Tide" }, on: { month: 9, nth: -1, weekday: 2 }, source: LAW },
    { key: "moon", name: { en: "New Moon" }, on: { dates: ["2027-11-08"] }, source: LAW },
  ],
  languages: ["en"],
  minimums: [{ amount: 380, source: LAW, unit: "sessions" }],
  parent: "default",
  passing: [
    { for: ["1"], kind: "always", source: LAW },
    { by: "area", for: ["upper"], kind: "marks", source: LAW },
    {
      by: "subject",
      carry: 1,
      council: true,
      kind: "marks",
      recovery: { keep: "average", most: 3, source: LAW },
      source: LAW,
    },
  ],
  scales: [
    { for: ["1"], key: "words", kind: "comment" },
    { better: "lower", key: "1-5", kind: "number", max: 5, min: 1, pass: 3, step: 0.5 },
  ],
  stages: [
    {
      grades: numberedGrades({ count: 5, firstAge: 7, name: { en: "Ring {n}" } }),
      key: "lower",
      name: { en: "Lower rings" },
    },
    {
      grades: numberedGrades({ count: 2, firstAge: 12, firstNumber: 6, name: { en: "Ring {n}" } }),
      key: "upper",
      name: { en: "Upper rings" },
    },
  ],
  subjects: [
    { area: "nature", key: "sea", name: { en: "Sea" } },
    { area: "nature", key: "sky", name: { en: "Sky" } },
    { area: "people", key: "trade", name: { en: "Trade" } },
  ],
  terms: [
    {
      count: 5,
      key: "tide",
      name: { en: "Tide {n}" },
      words: {
        en: { closeTerm: "Close the tide", terms: { one: "{count} tide", other: "{count} tides" } },
      },
    },
  ],
  week: [0, 1, 2, 3, 4],
  words: { en: { marks: "Weights", principal: "Harbormaster" } },
  year: { ends: { month: 5, nth: 1, weekday: 4 }, starts: { month: 7, nth: 2, weekday: 0 } },
};

const { ai: _ai, code: _code, parent: _parent, words: _words, ...rules } = VELDORA;

/** The same country as one school's own rules, for a school in a place nobody prepared. */
export const VELDORA_RULES: SchoolChanges = rules;
