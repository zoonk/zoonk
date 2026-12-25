import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { ABOUT_READING } from "../messages/tell-about-reading";
import { limitAiHelp } from "../places/ai-help";
import { findPlace } from "../places/find-place";
import { AI_HELP, type Stage, localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { AI_TOOLS, readSchoolSettings } from "../schools/school-settings";
import { toJson } from "../work/to-json";
import { isAiToolOn } from "./ai-tools";

const inSchool = z.strictObject({ schoolId: uuidSchema() });

const gradeSchema = z.object({
  help: z.enum(AI_HELP),
  key: z.string(),
  /** The most the country allows. */
  most: z.enum(AI_HELP),
  name: localizedSchema,
});

const settingsSchema = z.object({
  languages: z.array(z.string()),
  /** The country's own rule, when it has one. */
  law: z.url().nullable(),
  /** This person writes to every family here, and there are some to write to. */
  mayTellFamilies: z.boolean(),
  stages: z.array(
    z.object({ grades: z.array(gradeSchema), key: z.string(), name: localizedSchema }),
  ),
  /** When families were last told that a device may listen to their children. */
  toldAboutReading: z.iso.datetime().nullable(),
  tools: z.record(z.enum(AI_TOOLS), z.boolean()),
});

export type AiSettings = z.output<typeof settingsSchema>;

/** The grades the school teaches: its open year's, or the place's before it has one. */
async function readStages({
  db,
  school: { place: code, settings },
}: {
  db: SchoolsDb;
  school: Pick<SchoolFacts, "place" | "settings">;
}): Promise<{ languages: string[]; stages: readonly Stage[] }> {
  const year = await db.query.schoolYears.findFirst({
    orderBy: { startsOn: "desc" },
    where: { state: "open" },
  });

  return year ? yearRulesSchema.parse(year.rules) : findPlace({ changes: settings.place, code });
}

export const seeAiSettings = defineSchoolRead({
  area: "settings",
  input: inSchool,
  name: "seeAiSettings",
  output: settingsSchema,
  run: async ({ db, may, school }) => {
    const { languages, stages } = await readStages({ db, school });

    const told = await db.query.schoolMessages.findFirst({
      columns: { createdAt: true },
      orderBy: { createdAt: "desc" },
      where: ABOUT_READING,
    });

    const { ai } = school.settings;

    const limited = stages.map((stage) => ({
      grades: stage.grades.map((grade) => ({
        grade,
        ...limitAiHelp({ asked: ai[grade.key] ?? "off", code: school.place, grade }),
      })),
      stage,
    }));

    const law = limited.flatMap(({ grades }) => grades.flatMap(({ source }) => source ?? []))[0];

    return {
      languages,
      law: law?.url ?? null,
      mayTellFamilies: school.keepsRecords && may("change", "messages"),
      stages: limited.map(({ grades, stage }) => ({
        grades: grades.map(({ grade: { key, name }, help, most }) => ({ help, key, most, name })),
        key: stage.key,
        name: stage.name,
      })),
      toldAboutReading: told?.createdAt.toISOString() ?? null,
      tools: {
        comments: isAiToolOn(school.settings, "comments"),
        handwriting: isAiToolOn(school.settings, "handwriting"),
        messages: isAiToolOn(school.settings, "messages"),
        plansAndTests: isAiToolOn(school.settings, "plansAndTests"),
        questions: isAiToolOn(school.settings, "questions"),
        readAloud: isAiToolOn(school.settings, "readAloud"),
        writing: isAiToolOn(school.settings, "writing"),
      },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const changeSchema = z.union([
  z.strictObject({ grades: z.array(z.string()).min(1), help: z.enum(AI_HELP) }),
  z.strictObject({ isOn: z.boolean(), tool: z.enum(AI_TOOLS) }),
]);

/** One thing at a time: some grades, or one of the teachers' tools. */
export const changeAiSettings = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "settings",
  input: inSchool.extend({ change: changeSchema }),
  name: "changeAiSettings",
  output: z.object({ saved: z.literal(true) }),
  run: async ({ db, school }, { change }) => {
    const [row] = (
      await db.execute<{ settings: unknown }>(sql`
      SELECT settings FROM schools WHERE id = ${school.id}::uuid FOR UPDATE`)
    ).rows;

    const before = readSchoolSettings(row?.settings);

    if ("grades" in change) {
      const { stages } = await readStages({ db, school });
      const known = stages.flatMap((stage) => stage.grades);
      const grades = change.grades.map((key) => known.find((grade) => grade.key === key));

      const isAllowed = grades.every(
        (grade) =>
          grade &&
          limitAiHelp({ asked: change.help, code: school.place, grade }).help === change.help,
      );

      if (!isAllowed) {
        return refuse("pastTheLaw");
      }
    }

    const after =
      "grades" in change
        ? {
            ai: {
              ...before.ai,
              ...Object.fromEntries(change.grades.map((key) => [key, change.help])),
            },
          }
        : { aiTools: { ...before.aiTools, [change.tool]: change.isOn } };

    foundRow(
      await db
        .update(tables.schools)
        .set({ settings: toJson({ ...before, ...after }) })
        .where(eq(tables.schools.id, school.id))
        .returning({ id: tables.schools.id }),
    );

    return {
      after: toJson(after),
      before: toJson("ai" in after ? { ai: before.ai } : { aiTools: before.aiTools }),
      output: { saved: true as const },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
