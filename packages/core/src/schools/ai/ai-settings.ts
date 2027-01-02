import "server-only";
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
import { hasLessons } from "../plans/school-plan";
import { hasFamilies } from "../schools/has-families";
import { AI_TOOLS } from "../schools/school-settings";
import { changeSettings } from "../settings/change-settings";
import { toJson } from "../work/to-json";
import { isAiToolChosen } from "./ai-tools";
import { isTooYoungForAi } from "./may-use-ai";

const inSchool = z.strictObject({ schoolId: uuidSchema() });

const gradeSchema = z.object({
  help: z.enum(AI_HELP),
  key: z.string(),
  /** The most it may listen to them here, whatever help they get. */
  listens: z.enum(AI_HELP),
  /** The most the country allows. */
  most: z.enum(AI_HELP),
  name: localizedSchema,
});

const settingsSchema = z.object({
  /** There are families to write to, and to tell. */
  hasFamilies: z.boolean(),
  /** Without our lessons a model only puts messages in a family's language, so that's all there is to choose. */
  hasLessons: z.boolean(),
  languages: z.array(z.string()),
  /** The country's own rule, when it has one. */
  law: z.url().nullable(),
  /** This person writes to every family here, and there are some to write to. */
  mayTellFamilies: z.boolean(),
  stages: z.array(
    z.object({ grades: z.array(gradeSchema), key: z.string(), name: localizedSchema }),
  ),
  /** When families were told that a device listens to their children. */
  toldAboutReading: z.iso.datetime().nullable(),
  tools: z.record(z.enum(AI_TOOLS), z.boolean()),
});

export type AiSettings = z.output<typeof settingsSchema>;

const OFF = { help: "off", listens: "off", most: "off", source: null } as const;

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
        ...(isTooYoungForAi({ grade, school })
          ? OFF
          : {
              ...limitAiHelp({ asked: ai[grade.key] ?? "off", code: school.place, grade }),
              listens: limitAiHelp({ asked: "on", code: school.place, grade, use: "listening" })
                .help,
            }),
      })),
      stage,
    }));

    const law = limited.flatMap(({ grades }) => grades.flatMap(({ source }) => source ?? []))[0];

    return {
      hasFamilies: hasFamilies(school),
      hasLessons: hasLessons(school.plan),
      languages,
      law: law?.url ?? null,
      mayTellFamilies: hasFamilies(school) && may("change", "messages"),
      stages: limited.map(({ grades, stage }) => ({
        grades: grades.map(({ grade: { key, name }, help, listens, most }) => ({
          help,
          key,
          listens,
          most,
          name,
        })),
        key: stage.key,
        name: stage.name,
      })),
      toldAboutReading: told?.createdAt.toISOString() ?? null,
      tools: {
        comments: isAiToolChosen(school.settings, "comments"),
        handwriting: isAiToolChosen(school.settings, "handwriting"),
        messages: isAiToolChosen(school.settings, "messages"),
        plansAndTests: isAiToolChosen(school.settings, "plansAndTests"),
        questions: isAiToolChosen(school.settings, "questions"),
        readAloud: isAiToolChosen(school.settings, "readAloud"),
        writing: isAiToolChosen(school.settings, "writing"),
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
    if ("grades" in change) {
      const { stages } = await readStages({ db, school });
      const known = stages.flatMap((stage) => stage.grades);
      const grades = change.grades.map((key) => known.find((grade) => grade.key === key));

      const isAllowed = grades.every(
        (grade) =>
          grade &&
          (change.help === "off" || !isTooYoungForAi({ grade, school })) &&
          limitAiHelp({ asked: change.help, code: school.place, grade }).help === change.help,
      );

      if (!isAllowed) {
        return refuse("pastTheLaw");
      }
    }

    const { after, before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: ({ ai, aiTools }) =>
        "grades" in change
          ? { ai: { ...ai, ...Object.fromEntries(change.grades.map((key) => [key, change.help])) } }
          : { aiTools: { ...aiTools, [change.tool]: change.isOn } },
    });

    const changed = "grades" in change ? "ai" : "aiTools";

    return {
      after: toJson({ [changed]: after[changed] }),
      before: toJson({ [changed]: before[changed] }),
      output: { saved: true as const },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
