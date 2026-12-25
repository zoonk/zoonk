import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type CourseLevel, db } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { type ContentOwner } from "../_utils/content-organization";
import { type LibraryProvenance } from "../_utils/library-rows";
import { type IdentityCourse } from "../identity/_utils/identity-requests";
import {
  type LibraryIdentityResolution,
  resolveLibraryIdentities,
} from "../identity/resolve-library-identity";
import { withResolutions } from "../identity/resolve-prepared-identities";
import { type NewLessonDetails, createHomeChapterLessons } from "../lessons/create-library-lesson";
import { createSkill } from "../skills/create-skill";
import {
  type CurriculumAnalytics,
  type CurriculumScope,
  type GoalSkillRef,
} from "./curriculum-scope";

type LessonSkillName = { name: string; description: string };

type ResolvedLessonSkill = { id: string; name: string };

type ScopeContext = {
  analytics?: CurriculumAnalytics;
  provenance: LibraryProvenance;
  scope: CurriculumScope;
  /** For identity calls a learner waits on. */
  serviceTier?: ServiceTier;
};

type ScopeLesson = NewLessonDetails & {
  description: string;
  estimatedMinutes: number;
  skills: readonly LessonSkillName[];
  title: string;
};

type LessonContext = ScopeContext & {
  /** Whose lessons with no home are; see `createLibraryLesson`. */
  contentOwner?: ContentOwner;
  course: IdentityCourse | null;
  goalSkills: readonly GoalSkillRef[];
  homeChapterId: string | null;
  level: CourseLevel;
};

type ResolvedSkillRow = { created: boolean; id: string };

async function toSkillRow({
  provenance,
  resolution,
  scope,
  skill,
}: Omit<ScopeContext, "analytics"> & {
  resolution: LibraryIdentityResolution;
  skill: LessonSkillName & { level: CourseLevel };
}): Promise<ResolvedSkillRow> {
  if (resolution.kind === "existing") {
    return { created: false, id: resolution.id };
  }

  const created = await createSkill({
    ...scope,
    description: skill.description,
    example: null,
    identityKey: resolution.identityKey,
    level: skill.level,
    name: skill.name,
    provenance,
  });

  return { created: true, id: created.skill.id };
}

type ScopeSkillsInput = ScopeContext & {
  skills: readonly (LessonSkillName & { course?: string | null; level: CourseLevel })[];
};

export function planScopeSkills({
  analytics,
  provenance,
  scope,
  serviceTier,
  skills,
}: ScopeSkillsInput) {
  const unique = uniqueBy(skills, (skill) => normalizeString(skill.name));

  const batch = {
    analytics,
    requests: unique.map((skill) => ({
      audience: scope.audience,
      country: scope.country,
      course: skill.course ?? null,
      description: skill.description,
      goal: scope.generalGoal,
      kind: "skill" as const,
      language: scope.language,
      name: skill.name,
      ownerId: scope.ownerId,
      targetLanguage: scope.targetLanguage,
      teamId: scope.teamId,
    })),
    serviceTier,
  };

  return { batch, provenance, scope, skills, unique };
}

export async function storeScopeSkills({
  plan: { provenance, scope, skills, unique },
  resolutions,
}: {
  plan: ReturnType<typeof planScopeSkills>;
  resolutions: LibraryIdentityResolution[];
}) {
  const rows = await Promise.all(
    withResolutions(unique, resolutions).map(async ({ item, resolution }) => {
      const row = await toSkillRow({ provenance, resolution, scope, skill: item });
      return [normalizeString(item.name), row] as const;
    }),
  );

  const rowByName = new Map(rows);

  return skills.map(
    (skill) => rowByName.get(normalizeString(skill.name)) ?? { created: false, id: "" },
  );
}

/** Returns one skill id per requested name, preserving input order. */
export async function resolveScopeSkills(input: ScopeSkillsInput): Promise<string[]> {
  const plan = planScopeSkills(input);

  const rows = await storeScopeSkills({
    plan,
    resolutions: await resolveLibraryIdentities(plan.batch),
  });

  return rows.map((row) => row.id);
}

type ResolvedLessonSkills = { newSkills: boolean; skills: ResolvedLessonSkill[] };

export function planLessonSkills({
  goalSkills,
  lessons,
  level,
  ...context
}: LessonContext & { lessons: readonly ScopeLesson[] }) {
  const goalSkillNames = new Set(goalSkills.map(({ name }) => normalizeString(name)));

  const others = lessons
    .flatMap((lesson) => lesson.skills)
    .filter((skill) => !goalSkillNames.has(normalizeString(skill.name)))
    .map((skill) => ({ ...skill, course: context.course?.title ?? null, level }));

  return planScopeSkills({ ...context, skills: others });
}

function resolveLessonSkills({
  goalSkills,
  lessons,
  others,
  otherRows,
}: {
  goalSkills: readonly GoalSkillRef[];
  lessons: readonly ScopeLesson[];
  others: readonly LessonSkillName[];
  otherRows: readonly ResolvedSkillRow[];
}): ResolvedLessonSkills[] {
  const goalSkillRows = goalSkills.map(
    (skill) => [normalizeString(skill.name), { created: false, id: skill.id }] as const,
  );

  const rows = new Map([
    ...goalSkillRows,
    ...others.map(
      (skill, index) =>
        [normalizeString(skill.name), otherRows[index] ?? { created: false, id: "" }] as const,
    ),
  ]);

  return lessons.map((lesson) => {
    const resolved = lesson.skills.map((skill) => ({
      ...(rows.get(normalizeString(skill.name)) ?? { created: false, id: "" }),
      name: skill.name,
    }));

    const unique = resolved.filter(
      (skill, index) => skill.id && resolved.findIndex((other) => other.id === skill.id) === index,
    );

    return {
      newSkills: unique.length > 0 && unique.every((skill) => skill.created),
      skills: unique.map(({ id, name }) => ({ id, name })),
    };
  });
}

function toLessonBase({ context, lesson }: { context: LessonContext; lesson: ScopeLesson }) {
  const { contentOwner, course, level, scope } = context;

  return {
    audience: scope.audience,
    contentOwner,
    country: scope.country,
    course,
    description: lesson.description,
    goal: scope.generalGoal,
    language: scope.language,
    level,
    targetLanguage: scope.targetLanguage,
    title: lesson.title,
  };
}

function toNewLesson({
  context,
  identityKey,
  lesson,
  skills,
}: {
  context: LessonContext;
  identityKey: string;
  lesson: ScopeLesson;
  skills: readonly ResolvedLessonSkill[];
}) {
  const { level, provenance, scope } = context;

  return {
    canDo: lesson.canDo,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    identityKey,
    language: scope.language,
    level,
    provenance,
    skillIds: skills.map((skill) => skill.id),
    spec: lesson.spec,
    specRunId: lesson.specRunId,
    specStatus: lesson.specStatus,
    targetLanguage: scope.targetLanguage,
    title: lesson.title,
  };
}

function toSkillSet(skills: readonly ResolvedLessonSkill[]): string {
  const ids = skills.map((skill) => skill.id);
  return ids.toSorted().join("+");
}

function findSharedSkillSets(lessonSkills: readonly (readonly ResolvedLessonSkill[])[]) {
  const sets = lessonSkills.map((skills) => toSkillSet(skills));
  return new Set(sets.filter((set, index) => sets.indexOf(set) !== index));
}

type LessonInput = LessonContext & { lessons: readonly ScopeLesson[] };

export async function planScopeLessons({
  input: { lessons, ...context },
  plan,
  resolutions,
}: {
  input: LessonInput;
  plan: ReturnType<typeof planScopeSkills>;
  resolutions: LibraryIdentityResolution[];
}) {
  const otherRows = await storeScopeSkills({ plan, resolutions });

  const lessonSkills = resolveLessonSkills({
    goalSkills: context.goalSkills,
    lessons,
    otherRows,
    others: plan.skills,
  });

  const requested = lessons.flatMap((lesson, index) => {
    const { newSkills = false, skills = [] } = lessonSkills[index] ?? {};
    return skills.length > 0 ? [{ index, lesson, newSkills, skills }] : [];
  });

  const sharedSkillSets = findSharedSkillSets(requested.map((entry) => entry.skills));

  const batch = {
    analytics: context.analytics,
    requests: requested.map(({ lesson, newSkills, skills }) => ({
      ...toLessonBase({ context, lesson }),
      kind: "lesson" as const,
      newSkills,
      ownerId: context.scope.ownerId,
      sharesSkills: sharedSkillSets.has(toSkillSet(skills)),
      skills,
    })),
    serviceTier: context.serviceTier,
  };

  return { batch, context, count: lessons.length, requested };
}

/** The keys that lessons set aside still hold, so a new lesson of the same name needs its own. */
async function findSetAsideKeys({
  identityKeys,
  language,
}: {
  identityKeys: readonly string[];
  language: string;
}): Promise<Set<string>> {
  const lessons = await db.query.lessons.findMany({
    columns: { identityKey: true },
    where: { identityKey: { in: [...identityKeys] }, language, setAsideAt: { isNotNull: true } },
  });

  return new Set(lessons.map((lesson) => lesson.identityKey));
}

export async function storeScopeLessons({
  plan: { context, requested, count },
  resolutions,
}: {
  plan: Awaited<ReturnType<typeof planScopeLessons>>;
  resolutions: LibraryIdentityResolution[];
}) {
  const resolved = withResolutions(requested, resolutions);

  const newLessons = resolved.flatMap(({ item, resolution }) =>
    resolution.kind === "generate" ? [{ identityKey: resolution.identityKey, item }] : [],
  );

  const setAside = await findSetAsideKeys({
    identityKeys: newLessons.map(({ identityKey }) => identityKey),
    language: context.scope.language,
  });

  const created = await createHomeChapterLessons({
    contentOwner: context.contentOwner,
    homeChapterId: context.homeChapterId,
    lessons: newLessons.map(({ identityKey, item }) =>
      toNewLesson({
        context,
        identityKey: setAside.has(identityKey)
          ? `${identityKey}:${context.provenance.runId}`
          : identityKey,
        lesson: item.lesson,
        skills: item.skills,
      }),
    ),
    ownerId: context.scope.ownerId,
  });

  const ids = new Map([
    ...resolved.flatMap(({ item, resolution }) =>
      resolution.kind === "existing" ? [[item.index, resolution.id] as const] : [],
    ),
    ...newLessons.map(({ item }, position) => [item.index, created[position]?.lesson.id] as const),
  ]);

  return Array.from({ length: count }, (_, index) => ids.get(index) ?? null);
}

export async function resolveScopeLessons(input: LessonInput) {
  const skills = planLessonSkills(input);

  const plan = await planScopeLessons({
    input,
    plan: skills,
    resolutions: await resolveLibraryIdentities(skills.batch),
  });

  return storeScopeLessons({ plan, resolutions: await resolveLibraryIdentities(plan.batch) });
}
