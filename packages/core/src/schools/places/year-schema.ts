import { z } from "zod";
import { isBySkill } from "./passing-rule";
import {
  areaSchema,
  attendanceSchema,
  curriculumChoiceSchema,
  cycleSchema,
  dayLengthSchema,
  localizedSchema,
  passingSchema,
  reportCardSchema,
  scaleSchema,
  stageSchema,
  subjectSchema,
  yearMinimumSchema,
} from "./place-schema";
import { placeWordsSchema } from "./place-words-schema";
import { ruleFor } from "./rule-for";

export const schoolDaySchema = z.strictObject({
  date: z.iso.date(),
  for: z.array(z.string()).min(1).optional(),
  kind: z.enum(["event", "make-up", "no-class"]),
  title: z.string().optional(),
});
export type SchoolDay = z.infer<typeof schoolDaySchema>;

const yearTermSchema = z.strictObject({
  ends: z.iso.date(),
  key: z.string(),
  name: localizedSchema,
  starts: z.iso.date(),
  weight: z.number().positive(),
});

const yearShape = z.strictObject({
  areas: z.array(areaSchema),
  attendance: attendanceSchema,
  curricula: z.array(curriculumChoiceSchema),
  cycle: cycleSchema.default({ by: "week", weeks: 1 }),
  dayLength: z.array(dayLengthSchema).default([]),
  days: z.array(schoolDaySchema).describe("What the school adds: storms, strikes, make-up days"),
  ends: z.iso.date(),
  holidays: z.array(z.strictObject({ date: z.iso.date(), key: z.string(), name: localizedSchema })),
  languages: z.array(z.string()).min(1),
  minimums: z.array(yearMinimumSchema),
  passing: z.array(passingSchema),
  place: z.string(),
  reportCard: reportCardSchema,
  scales: z.array(scaleSchema),
  stages: z.array(stageSchema),
  starts: z.iso.date(),
  subjects: z.array(subjectSchema),
  terms: z.array(yearTermSchema).min(1),
  undatedHolidays: z.array(z.string()).describe("Holidays whose date isn't announced yet"),
  week: z.array(z.int()),
  words: placeWordsSchema.describe("How this year's terms are called"),
});

type Issue = { message: string; path: (number | string)[] };

function findRepeated(keys: string[]): string[] {
  return keys.filter((key, index) => keys.indexOf(key) !== index);
}

function findGradeIssues(year: z.infer<typeof yearShape>): Issue[] {
  const { stages } = year;

  return stages.flatMap((stage) =>
    stage.grades.flatMap(({ key: grade }) => {
      const scale = ruleFor({ grade, rules: year.scales, stages });
      const passing = ruleFor({ grade, rules: year.passing, stages });
      const taken = ruleFor({ grade, rules: year.attendance.taken, stages });
      const hasSkills = isBySkill({ grade, rules: year });
      const needsMark = passing && passing.kind !== "always" && !hasSkills;

      return [
        !scale && { message: `Grade ${grade} has no scale`, path: ["scales"] },
        !passing && { message: `Grade ${grade} has no way to pass`, path: ["passing"] },
        hasSkills &&
          scale?.kind !== "levels" && {
            message: `Grade ${grade} is reported by skill, which takes levels`,
            path: ["reportCard"],
          },
        !taken && { message: `Grade ${grade} never takes attendance`, path: ["attendance"] },
        needsMark &&
          scale?.kind === "comment" && {
            message: `Grade ${grade} gets comments only, so marks can't decide who passes`,
            path: ["passing"],
          },
        needsMark &&
          scale &&
          scale.kind !== "comment" &&
          scale.pass === undefined && {
            message: `Grade ${grade} is passed by marks and its scale has no pass mark`,
            path: ["scales"],
          },
      ].filter((issue) => typeof issue === "object" && issue !== null);
    }),
  );
}

function findUnknownGrades(year: z.infer<typeof yearShape>): Issue[] {
  const known = new Set(
    year.stages.flatMap((stage) => [stage.key, ...stage.grades.map(({ key }) => key)]),
  );

  const reaching = {
    attendance: [...year.attendance.inMark, ...year.attendance.minimums, ...year.attendance.taken],
    curricula: year.curricula,
    dayLength: year.dayLength,
    minimums: year.minimums,
    passing: year.passing,
    reportCard: [...year.reportCard.bySkill, ...year.reportCard.habits],
    scales: year.scales,
    subjects: year.subjects,
  };

  return Object.entries(reaching).flatMap(([field, rules]) =>
    rules
      .flatMap((rule) => rule.for ?? [])
      .filter((key) => !known.has(key))
      .map((key) => ({ message: `No stage or grade is called ${key}`, path: [field] })),
  );
}

function findDateIssues(year: z.infer<typeof yearShape>): Issue[] {
  const limits = [
    year.starts,
    ...year.terms.flatMap(({ ends, starts }) => [starts, ends]),
    year.ends,
  ];

  const inOrder = limits.every((date, index) => index === 0 || (limits[index - 1] ?? "") <= date);

  const overlap = year.terms.some(
    (term, index) => term.starts <= (year.terms[index - 1]?.ends ?? ""),
  );

  return inOrder && !overlap
    ? []
    : [{ message: "Terms follow one another inside the year", path: ["terms"] }];
}

function findKeyIssues(year: z.infer<typeof yearShape>): Issue[] {
  const lists = {
    attendance: year.attendance.codes.map(({ key }) => key),
    scales: year.scales.map(({ key }) => key),
    stages: year.stages.flatMap((stage) => [stage.key, ...stage.grades.map(({ key }) => key)]),
    subjects: year.subjects.map(({ key }) => key),
  };

  return Object.entries(lists).flatMap(([field, keys]) =>
    findRepeated(keys).map((key) => ({ message: `${key} is used twice`, path: [field] })),
  );
}

/** One school year's own copy of its rules. Marks and the calendar read only this. */
export const yearRulesSchema = yearShape.superRefine((year, context) => {
  const issues = [
    ...findDateIssues(year),
    ...findGradeIssues(year),
    ...findKeyIssues(year),
    ...findUnknownGrades(year),
  ];

  for (const issue of issues) {
    context.addIssue({ code: "custom", ...issue });
  }
});
export type YearRules = z.infer<typeof yearRulesSchema>;
