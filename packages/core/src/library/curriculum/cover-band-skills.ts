import "server-only";
import { findTeachingChapters } from "@zoonk/ai/tasks/curriculum/teaching-chapters";
import { toContentAnalytics } from "../generation/content-analytics";
import {
  type BandAnchors,
  type BandInput,
  type BandPlan,
  type BandWait,
  getBandTier,
  toBandAnchors,
} from "./band-outline";
import { keepToOneSubject, loadBandChapters, tagTeachingChapters } from "./teaching-chapters";

export type BandCoverage = { anchors: BandAnchors; plan: BandPlan; taughtSkillIds: string[] };

export async function coverBandSkills({
  background,
  waitedSkillId,
  ...input
}: BandInput & BandWait): Promise<BandCoverage> {
  const { analytics, courseId, plan, scope, skillAreas, workflowRunId } = input;

  const asked = [...plan.skills, ...plan.extensions.map((extension) => extension.skill)];

  const chapters =
    plan.writesWholeBand || scope.ownerId || asked.length === 0
      ? []
      : await loadBandChapters({
          courseId,
          level: plan.level,
          readers: scope,
          withToolChapters: !plan.withoutTools,
        });

  if (chapters.length === 0) {
    return { anchors: {}, plan, taughtSkillIds: [] };
  }

  const numbers = new Map(chapters.map((chapter, index) => [chapter.chapterId, index + 1]));

  const { data } = await findTeachingChapters({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapters: chapters.map(({ lessons, title }) => ({ lessons, title })),
    courseTitle: plan.courseTitle,
    exam: Boolean(scope.exams?.length),
    language: scope.language,
    level: plan.level,
    serviceTier: getBandTier({ background, plan, waitedSkillId }),
    skills: [
      ...plan.skills.map(({ description, key, name }) => ({ description, key, name })),
      ...plan.extensions.map(({ chapters: taught, skill }) => ({
        description: skill.description,
        key: skill.key,
        name: skill.name,
        taughtIn: taught.flatMap((chapter) => numbers.get(chapter.chapterId) ?? []),
      })),
    ],
  });

  const chapterAt = (number: number | null) =>
    number === null ? null : (chapters[number - 1]?.chapterId ?? null);

  const answers = new Map(data.map((answer) => [answer.key, answer]));

  const found = asked.flatMap((skill) => {
    const chapterId = chapterAt(answers.get(skill.key)?.chapter ?? null);
    return chapterId ? [{ chapterId, skill }] : [];
  });

  const teaching = keepToOneSubject({ chapters, scope, skillAreas, teaching: found });

  await tagTeachingChapters({
    courseId,
    tags: [...Map.groupBy(teaching, (entry) => entry.chapterId)].map(([chapterId, entries]) => ({
      chapterId,
      skillIds: entries.map((entry) => entry.skill.id),
    })),
  });

  const taught = new Set(teaching.map((entry) => entry.skill.id));
  const untaught = plan.skills.filter((skill) => !taught.has(skill.id));

  return {
    anchors: toBandAnchors({ answers, chapters, keys: untaught.map((skill) => skill.key) }),
    plan: {
      ...plan,
      extensions: plan.extensions.filter((extension) => !taught.has(extension.skill.id)),
      skills: untaught,
      taughtElsewhere: [...plan.taughtElsewhere, ...teaching.map((entry) => entry.skill.name)],
    },
    taughtSkillIds: [...taught],
  };
}
