import { buildSkillIdentityKey, scopeCompanyKey } from "@zoonk/utils/identity-key";
import { type JsonObject, type JsonValue, isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { type TransactionClient, foundRow, tables } from "../../index";
import { type SeedLanguage, localizeObject } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { libraryIds } from "./library-ids";
import { type SeedCourse, type SeedItem, type SeedSkill } from "./types";

type CourseLanguage = {
  /** Whose private course it is, when it's a company's own. */
  company?: { isPrivate?: boolean; organizationId: string };
  course: SeedCourse;
  language: SeedLanguage;
  db: TransactionClient;
};

function privateOwnerOf({ company }: Pick<CourseLanguage, "company">): string | null {
  return company?.isPrivate ? company.organizationId : null;
}

export type SkillIds = ReadonlyMap<string, string>;

function targetLanguageOf(course: SeedCourse): string | null {
  return course.targetLanguage ?? null;
}

function identityKeyOf(
  { company, course, language }: Omit<CourseLanguage, "prisma">,
  skill: SeedSkill,
): string {
  return scopeCompanyKey({
    key: buildSkillIdentityKey({
      name: skill.name.in(language),
      targetLanguage: targetLanguageOf(course),
    }),
    organizationId: privateOwnerOf({ company }),
    teamOnly: true,
  });
}

export function skillIdOf(course: SeedCourse, skillIds: SkillIds, key: string): string {
  const id = skillIds.get(key);

  if (!id) {
    throw new Error(`Seed course "${course.key}" has no skill "${key}"`);
  }

  return id;
}

/**
 * Identity search keeps one skill per identity, so a skill the app already wrote under the same
 * name is the seed's skill too, under the app's id.
 */
export async function findSkillIds(context: CourseLanguage): Promise<SkillIds> {
  const { course, language, db } = context;

  const skills = course.skills.map((skill) => ({
    identityKey: identityKeyOf(context, skill),
    key: skill.key,
  }));

  const rows = await db.query.skills.findMany({
    columns: { id: true, identityKey: true },
    where: { identityKey: { in: skills.map((skill) => skill.identityKey) }, language },
  });

  const byIdentity = new Map(rows.map((row) => [row.identityKey, row.id]));

  return new Map(
    skills.map(({ identityKey, key }) => [
      key,
      byIdentity.get(identityKey) ?? libraryIds.skill(course.key, key, language),
    ]),
  );
}

async function upsertSkill(context: CourseLanguage, skill: SeedSkill) {
  const { course, language, db } = context;
  const id = libraryIds.skill(course.key, skill.key, language);
  const name = skill.name.in(language);
  const targetLanguage = targetLanguageOf(course);

  const data = {
    description: skill.description.in(language),
    example: skill.example?.in(language) ?? null,
    identityKey: identityKeyOf(context, skill),
    language,
    level: skill.level,
    name,
    normalizedName: normalizeString(name),
    organizationId: privateOwnerOf(context),
    targetLanguage,
    visibility: privateOwnerOf(context) ? ("private" as const) : ("public" as const),
    ...SEED_PROVENANCE,
  };

  await db
    .insert(tables.skills)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.skills.id });
}

export async function writeSkills(context: CourseLanguage): Promise<SkillIds> {
  const { course, language, db } = context;
  const skillIds = await findSkillIds(context);

  const ownSkills = course.skills.filter(
    (skill) => skillIds.get(skill.key) === libraryIds.skill(course.key, skill.key, language),
  );

  await Promise.all(ownSkills.map((skill) => upsertSkill(context, skill)));

  const edges = course.skills.flatMap((skill) =>
    (skill.prerequisites ?? []).map((prerequisite) => ({
      prerequisiteId: skillIdOf(course, skillIds, prerequisite),
      skillId: skillIdOf(course, skillIds, skill.key),
    })),
  );

  await Promise.all(
    edges.map((edge) => db.insert(tables.skillPrerequisites).values(edge).onConflictDoNothing()),
  );

  return skillIds;
}

function completeItemContent(item: SeedItem, language: SeedLanguage): JsonObject {
  const content = localizeObject(item.content, language);

  if (item.format === "multipleChoice") {
    return { fixedOrder: false, image: null, select: 1, visual: null, ...content };
  }

  if (item.format === "trueFalse" || item.format === "typed") {
    return { image: null, visual: null, ...content };
  }

  if (item.format === "numeric") {
    return { entry: { kind: "number", places: null }, otherSolutions: [], ...content };
  }

  if (item.format === "essay" && Array.isArray(content.rubric)) {
    return {
      ...content,
      rubric: content.rubric.map((row: JsonValue | null) =>
        isJsonObject(row) ? { points: null, ...row } : row,
      ),
    };
  }

  return content;
}

export async function writeItems({
  course,
  language,
  db,
  skillIds,
}: CourseLanguage & { skillIds: SkillIds }): Promise<void> {
  await Promise.all(
    course.items.map((item) => {
      const id = libraryIds.item(course.key, item.key, language);

      const data = {
        content: completeItemContent(item, language),
        difficulty: item.difficulty,
        examBlueprintId: item.exam ? libraryIds.blueprint(item.exam, language) : null,
        format: item.format,
        language,
        skillId: skillIdOf(course, skillIds, item.skill),
        ...SEED_PROVENANCE,
      };

      return db
        .insert(tables.items)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.items.id })
        .returning()
        .then(foundRow);
    }),
  );
}

/** Words and sentences are shared per target language, so an existing row is reused as is. */
export async function writeVocabulary({
  course,
  language,
  organizationId,
  db,
}: CourseLanguage & { organizationId: string }) {
  const targetLanguage = course.targetLanguage ?? language;

  const words = await Promise.all(
    (course.words ?? []).map(async (entry) => {
      await db
        .insert(tables.words)
        .values({
          organizationId,
          romanization: entry.romanization,
          targetLanguage,
          word: entry.text,
        })
        .onConflictDoNothing();

      const word = await db.query.words
        .findFirst({
          columns: { id: true },
          where: { organizationId, readingKey: "", targetLanguage, word: entry.text },
        })
        .then(foundRow);

      if (entry.pronunciation) {
        const guide = {
          generatedAt: null,
          model: null,
          promptVersion: null,
          pronunciation: entry.pronunciation.in(language),
          runId: null,
          tip: entry.tip?.in(language) ?? null,
        };

        await db
          .insert(tables.wordPronunciations)
          .values({ ...guide, userLanguage: language, wordId: word.id })
          .onConflictDoUpdate({
            set: guide,
            target: [tables.wordPronunciations.wordId, tables.wordPronunciations.userLanguage],
          });
      }

      return [entry.text, word.id] as const;
    }),
  );

  const sentences = await Promise.all(
    (course.sentences ?? []).map(async (entry) => {
      await db
        .insert(tables.sentences)
        .values({
          organizationId,
          romanization: entry.romanization,
          sentence: entry.text,
          targetLanguage,
        })
        .onConflictDoNothing();

      const sentence = await db.query.sentences
        .findFirst({
          columns: { id: true },
          where: { organizationId, sentence: entry.text, targetLanguage },
        })
        .then(foundRow);

      return [entry.text, sentence.id] as const;
    }),
  );

  return { sentenceIds: new Map(sentences), wordIds: new Map(words) };
}
