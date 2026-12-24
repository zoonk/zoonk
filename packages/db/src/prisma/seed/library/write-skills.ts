import { buildSkillIdentityKey } from "@zoonk/utils/identity-key";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { type Prisma, type PrismaClient } from "../../../generated/prisma/client";
import { type SeedLanguage, localizeObject } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { libraryIds } from "./library-ids";
import { type SeedCourse, type SeedItem, type SeedSkill } from "./types";

type CourseLanguage = { course: SeedCourse; language: SeedLanguage; prisma: PrismaClient };

export type SkillIds = ReadonlyMap<string, string>;

function targetLanguageOf(course: SeedCourse): string | null {
  return course.targetLanguage ?? null;
}

function identityKeyOf(course: SeedCourse, skill: SeedSkill, language: SeedLanguage): string {
  return buildSkillIdentityKey({
    name: skill.name.in(language),
    targetLanguage: targetLanguageOf(course),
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
export async function findSkillIds({
  course,
  language,
  prisma,
}: CourseLanguage): Promise<SkillIds> {
  const skills = course.skills.map((skill) => ({
    identityKey: identityKeyOf(course, skill, language),
    key: skill.key,
  }));

  const rows = await prisma.skill.findMany({
    select: { id: true, identityKey: true },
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

async function upsertSkill({ course, language, prisma }: CourseLanguage, skill: SeedSkill) {
  const id = libraryIds.skill(course.key, skill.key, language);
  const name = skill.name.in(language);
  const targetLanguage = targetLanguageOf(course);

  const data = {
    description: skill.description.in(language),
    example: skill.example?.in(language) ?? null,
    identityKey: identityKeyOf(course, skill, language),
    language,
    level: skill.level,
    name,
    normalizedName: normalizeString(name),
    targetLanguage,
    ...SEED_PROVENANCE,
  };

  await prisma.skill.upsert({ create: { id, ...data }, update: data, where: { id } });
}

export async function writeSkills(context: CourseLanguage): Promise<SkillIds> {
  const { course, language, prisma } = context;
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
    edges.map((edge) =>
      prisma.skillPrerequisite.upsert({
        create: edge,
        update: {},
        where: { skillId_prerequisiteId: edge },
      }),
    ),
  );

  return skillIds;
}

function completeItemContent(item: SeedItem, language: SeedLanguage): Prisma.InputJsonObject {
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
      rubric: content.rubric.map((row: Prisma.InputJsonValue | null) =>
        isJsonObject(row) ? { points: null, ...row } : row,
      ),
    };
  }

  return content;
}

export async function writeItems({
  course,
  language,
  prisma,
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
        stage: course.stage ?? null,
        ...SEED_PROVENANCE,
      };

      return prisma.item.upsert({ create: { id, ...data }, update: data, where: { id } });
    }),
  );
}

/** Words and sentences are shared per target language, so an existing row is reused as is. */
export async function writeVocabulary({
  course,
  language,
  organizationId,
  prisma,
}: CourseLanguage & { organizationId: string }) {
  const targetLanguage = course.targetLanguage ?? language;

  const words = await Promise.all(
    (course.words ?? []).map(async (entry) => {
      const word = await prisma.word.upsert({
        create: {
          organizationId,
          romanization: entry.romanization,
          targetLanguage,
          word: entry.text,
        },
        update: {},
        where: { orgWord: { organizationId, readingKey: "", targetLanguage, word: entry.text } },
      });

      if (entry.pronunciation) {
        const guide = {
          generatedAt: null,
          model: null,
          promptVersion: null,
          pronunciation: entry.pronunciation.in(language),
          runId: null,
          tip: entry.tip?.in(language) ?? null,
        };

        await prisma.wordPronunciation.upsert({
          create: { ...guide, userLanguage: language, wordId: word.id },
          update: guide,
          where: { wordPronunciation: { userLanguage: language, wordId: word.id } },
        });
      }

      return [entry.text, word.id] as const;
    }),
  );

  const sentences = await Promise.all(
    (course.sentences ?? []).map(async (entry) => {
      const sentence = await prisma.sentence.upsert({
        create: {
          organizationId,
          romanization: entry.romanization,
          sentence: entry.text,
          targetLanguage,
        },
        update: {},
        where: { orgSentence: { organizationId, sentence: entry.text, targetLanguage } },
      });

      return [entry.text, sentence.id] as const;
    }),
  );

  return { sentenceIds: new Map(sentences), wordIds: new Map(words) };
}
