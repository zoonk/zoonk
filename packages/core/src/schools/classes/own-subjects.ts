import "server-only";
import { randomUUID } from "node:crypto";
import { tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type Place } from "../places/find-place";
import { isForGrownUps } from "../places/grown-ups";
import { changeSettings } from "../settings/change-settings";
import { holdUnclosedYear, saveYearRules } from "../years/saved-year";
import { readClassRules } from "./class-rules";

const MAX_NAME = 80;

const toWords = (name: string) => normalizeString(name).replaceAll(/\s+/gu, " ").trim();

/**
 * The key of each of these subjects, by its name, at a school that names its own. One it has keeps the key it had, and
 * a new one is there for every class of the year and for the years to come.
 */
export async function nameSubjects(
  db: SchoolsDb,
  { names, schoolId, yearId }: { names: readonly string[]; schoolId: string; yearId: string },
): Promise<{ keyOf: (name: string) => string | undefined; subjects: Place["subjects"] }> {
  // Held first, so two people who write the same one at once share it.
  const { rules } = await holdUnclosedYear(db, yearId);

  const keys = new Map(
    rules.subjects.flatMap(({ key, name }) =>
      Object.values(name).map((said) => [toWords(said), key] as const),
    ),
  );

  const language = rules.languages[0] ?? "en";

  const added = [...new Map(names.map((name) => [toWords(name), name.trim()])).entries()]
    .filter(([words]) => words && !keys.has(words))
    .map(([words, name]) => {
      const key = `own-${randomUUID()}`;
      keys.set(words, key);
      return { key, name: { [language]: name } };
    });

  const subjects = [...rules.subjects, ...added];

  if (added.length > 0) {
    await saveYearRules(db, { id: yearId, rules: { ...rules, subjects } });

    await changeSettings(db, {
      schoolId,
      toNext: ({ place }) => ({
        place: { ...place, subjects: [...(place.subjects ?? []), ...added] },
      }),
    });
  }

  return { keyOf: (name) => keys.get(toWords(name)), subjects };
}

/** A subject of one class by the name people there give it, at a university, whose list no country has. */
export const addNamedSubject = defineSchoolChange({
  alsoChanges: ["settings", "teaching"],
  area: "classes",
  input: z.strictObject({ classId: uuidSchema(), name: z.string().trim().min(1).max(MAX_NAME) }),
  name: "addNamedSubject",
  output: z.object({}),
  run: async ({ db, school }, { classId, name }) => {
    const { rules, yearId } = await readClassRules(db, classId);

    if (!isForGrownUps(rules)) {
      return refuse("notFound");
    }

    const { keyOf } = await nameSubjects(db, { names: [name], schoolId: school.id, yearId });
    const subjectKey = keyOf(name) ?? refuse("notFound");
    await db.insert(tables.classSubjects).values({ classId, subjectKey }).onConflictDoNothing();
    return { after: { name }, before: null, output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
