import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { findColumnScale } from "../marks/book-cell";
import { checkYearRules, toSchoolChanges } from "../places/check-rules";
import { findPlace } from "../places/find-place";
import { isBySkill } from "../places/passing-rule";
import { skillReportsSchema } from "../places/place-file-schema";
import {
  attendanceMinimumSchema,
  levelScaleSchema,
  localizedSchema,
  passingSchema,
  scaleSchema,
} from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { isSameScale } from "../places/scale-values";
import { type YearRules } from "../places/year-schema";
import { holdUnclosedYear, readYear, saveYearRules } from "../years/saved-year";
import { changeSettings } from "./change-settings";
import { applyGradingChange, gradingChangeSchema } from "./grading-change";
import {
  changesAnything,
  countClosedMarks,
  countGradingEffects,
  gradingEffectsSchema,
  readMarks,
} from "./grading-effects";
import { groupGrades } from "./rule-by-grade";

const named = z.object({ key: z.string(), name: localizedSchema });
const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });

const changeSchema = z.strictObject({
  change: gradingChangeSchema,
  grades: z.array(z.string()).min(1),
  yearId: uuidSchema(),
});

function readGrading({ grade, rules }: { grade: string; rules: YearRules }) {
  const { attendance, passing, reportCard, scales, stages } = rules;

  return {
    attendance: ruleFor({ grade, rules: attendance.minimums, stages }),
    habits: ruleFor({ grade, rules: reportCard.habits, stages })?.levels ?? null,
    isBySkill: isBySkill({ grade, rules }),
    passing: ruleFor({ grade, rules: passing, stages }),
    scale: ruleFor({ grade, rules: scales, stages }),
  };
}

/** How each group of grades is marked and what it takes to pass. */
export const seeGrading = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ yearId: uuidSchema() }),
  name: "seeGrading",
  notOnPhone: "setup",
  output: z.object({
    groups: z.array(
      z.object({
        attendance: attendanceMinimumSchema.nullable(),
        grades: z.array(named),
        /** Levels to start from, where the place has some. */
        habitLevels: levelScaleSchema.shape.levels.nullable(),
        /** What each habit of work is marked on. Null where nobody marks any. */
        habits: levelScaleSchema.shape.levels.nullable(),
        isBySkill: z.boolean(),
        passing: passingSchema.nullable(),
        scale: scaleSchema.nullable(),
        /** Levels to start from, where reports by skill are the custom for these grades. */
        skillLevels: skillReportsSchema.pick({ levels: true, pass: true }).nullable(),
      }),
    ),
    languages: z.array(z.string()),
    state: z.enum(["draft", "open", "closed"]),
  }),
  run: async ({ db, school, target }) => {
    const { rules, state } = await readYear(db, target.id);
    const { stages } = rules;
    const every = stages.flatMap(({ grades }) => grades);
    const { habitLevels, skillReports } = findPlace({ code: school.place });

    const toRules = (grade: string) => ({
      ...readGrading({ grade, rules }),
      habitLevels: habitLevels?.levels ?? null,
      skillLevels:
        skillReports && ruleFor({ grade, rules: [skillReports], stages })
          ? { levels: skillReports.levels, pass: skillReports.pass }
          : null,
    });

    const groups = groupGrades({ stages, toRules });

    return {
      groups: groups.map((keys) => ({
        ...toRules(keys[0] ?? ""),
        grades: every.filter(({ key }) => keys.includes(key)),
      })),
      languages: rules.languages,
      state,
    };
  },
  target: yearOf,
});

type Asked = Pick<z.output<typeof changeSchema>, "change" | "grades">;

/** The rules after the change, and what it would do to what's already there. */
async function weigh({
  asked: { change, grades },
  db,
  rules,
  yearId,
}: {
  asked: Asked;
  db: SchoolsDb;
  rules: YearRules;
  yearId: string;
}) {
  const changed = applyGradingChange({ change, grades, rules });
  const checked = checkYearRules({ change: changed, rules });

  if (checked.status === "invalid") {
    return { broken: checked.broken, status: "invalid" as const };
  }

  const marks = await readMarks(db, { grades, yearId });

  // Marks already on a scale can't be read on another one: a grade's own, and its habits'.
  const countTurned = async (kind: "byHand" | "habit") => {
    const isHabit = kind === "habit";

    const isSame = grades.every((gradeKey) =>
      isSameScale(
        findColumnScale(rules, { gradeKey }, kind),
        findColumnScale(checked.rules, { gradeKey }, kind),
      ),
    );

    return isSame
      ? 0
      : marks.filter((mark) => mark.isHabit === isHabit).length +
          (await countClosedMarks(db, { grades, isHabit, yearId }));
  };

  const given = (await countTurned("byHand")) + (await countTurned("habit"));

  if (given > 0) {
    return { changed, marks: given, status: "nextYear" as const };
  }

  return {
    changed,
    effects: await countGradingEffects({
      after: checked.rules,
      before: rules,
      db,
      grades,
      marks,
      yearId,
    }),
    rules: checked.rules,
    status: "ready" as const,
  };
}

const lawSchema = z.object({ at: z.string().optional(), url: z.string() });

/** What a change would do, before anyone says yes to it. */
export const previewGrading = defineSchoolRead({
  area: "settings",
  input: changeSchema,
  name: "previewGrading",
  notOnPhone: "setup",
  output: z.discriminatedUnion("status", [
    z.object({ effects: gradingEffectsSchema, status: z.literal("ready") }),
    /** Marks are already on this scale, so another one starts with the next year. */
    z.object({ marks: z.number(), status: z.literal("nextYear") }),
    z.object({
      /** The place's law, when that's what it goes under. */
      law: lawSchema.nullable(),
      least: z.number().nullable(),
      status: z.literal("invalid"),
    }),
  ]),
  run: async ({ db }, { yearId, ...asked }) => {
    const { rules } = await readYear(db, yearId);
    const result = await weigh({ asked, db, rules, yearId });

    return result.status === "invalid"
      ? {
          law: result.broken?.source ?? null,
          least: result.broken?.least ?? null,
          status: result.status,
        }
      : result;
  },
  target: yearOf,
});

/** The rules of a year being made ready, which take what this one couldn't. */
async function changeDraft({ asked, db }: { asked: Asked; db: SchoolsDb }): Promise<void> {
  const draft = await db.schoolYear.findFirst({ select: { id: true }, where: { state: "draft" } });

  if (draft) {
    const { id, rules } = await holdUnclosedYear(db, draft.id);
    const changed = applyGradingChange({ ...asked, rules });
    const checked = checkYearRules({ change: changed, rules });
    await saveYearRules(db, { id, rules: checked.status === "ready" ? checked.rules : rules });
  }
}

/**
 * The same change on the rules the years to come start from, which may already say something else for other
 * grades. What doesn't hold together there leaves them as they were, and next year's settings change it.
 */
function changeFuture({
  asked,
  isNow,
  place,
  rules,
  school,
}: {
  asked: Asked;
  isNow: boolean;
  place: SchoolFacts["settings"]["place"];
  rules: YearRules;
  school: SchoolFacts;
}) {
  const { attendance, passing, reportCard, scales, stages } = findPlace({
    changes: place,
    code: school.place,
  });

  const future = { ...rules, attendance, passing, reportCard, scales, stages };
  const change = applyGradingChange({ ...asked, rules: future });
  const checked = checkYearRules({ change, rules: future });

  if (checked.status === "ready") {
    return toSchoolChanges(change);
  }

  // It was asked for next year alone, so nothing would change at all.
  return isNow ? {} : refuse(checked.broken ? "underTheLaw" : "rules");
}

const GRADING = ["attendance", "passing", "reportCard", "scales"] as const;

function pickGrading(rules: Partial<YearRules>) {
  return Object.fromEntries(
    GRADING.flatMap((key) => (rules[key] ? [[key, JSON.stringify(rules[key])]] : [])),
  );
}

/** Changes how grades are marked and passed, once whoever asks has seen what it does. */
export const changeGrading = defineSchoolChange({
  alsoChanges: ["marks", "results"],
  area: "settings",
  input: changeSchema.extend({
    /** What the preview said it does. If that changed since, nothing is saved. */
    seen: gradingEffectsSchema.nullable(),
    /** This year keeps its scale and the next one takes the new one. */
    when: z.enum(["nextYear", "now"]).default("now"),
  }),
  name: "changeGrading",
  notOnPhone: "setup",
  output: z.object({ effects: gradingEffectsSchema.nullable() }),
  run: async ({ db, school }, { seen, when, yearId, ...asked }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);
    const result = await weigh({ asked, db, rules, yearId });

    if (result.status === "invalid") {
      return refuse(result.broken ? "underTheLaw" : "rules");
    }

    const isNow = when === "now";

    if (isNow && result.status === "nextYear") {
      return refuse("hasMarks");
    }

    const effects = isNow && result.status === "ready" ? result.effects : null;

    if (effects && changesAnything(effects) && JSON.stringify(effects) !== JSON.stringify(seen)) {
      return refuse("changedMeanwhile");
    }

    if (isNow && result.status === "ready") {
      await saveYearRules(db, { id, rules: result.rules });
    }

    await changeDraft({ asked, db });

    await changeSettings(db, {
      schoolId: school.id,
      toNext: ({ place }) => ({
        place: { ...place, ...changeFuture({ asked, isNow, place, rules, school }) },
      }),
    });

    return {
      after: { ...pickGrading(result.changed), effects, grades: asked.grades, when },
      before: pickGrading({
        ...(result.changed.attendance && { attendance: rules.attendance }),
        ...(result.changed.passing && { passing: rules.passing }),
        ...(result.changed.reportCard && { reportCard: rules.reportCard }),
        ...(result.changed.scales && { scales: rules.scales }),
      }),
      output: { effects },
    };
  },
  target: yearOf,
});
