import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { deleteUploadedBlob } from "../../library/sources/upload-blob";
import { TEAM_COURSE, endTeamStudy } from "./_utils/end-team-study";

const onlyId = { select: { id: true } } as const;

/** What only one company's team may open, by the columns every kind of content shares. */
function ownedBy(organizationId: string) {
  return { organizationId, ownerId: null, visibility: "private" } as const;
}

function questionsOf(organizationId: string) {
  return { OR: [{ teamOnly: true }, { skill: ownedBy(organizationId) }], organizationId };
}

/** Cached lessons name the company they're for, and whoever reads one is checked against that. */
async function listCacheTags(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const [courses, chapters, lessons] = await Promise.all([
    tx.course.findMany({ ...onlyId, where: { ...TEAM_COURSE, organizationId } }),
    tx.chapter.findMany({ ...onlyId, where: ownedBy(organizationId) }),
    tx.lesson.findMany({ ...onlyId, where: ownedBy(organizationId) }),
  ]);

  return [
    ...courses.flatMap(({ id }) => [getCourseCacheTag(id), getCourseCurriculumCacheTag(id)]),
    ...chapters.map(({ id }) => getLibraryChapterCacheTag(id)),
    ...lessons.map(({ id }) => getLibraryLessonCacheTag(id)),
  ];
}

type Move = { from: string; to: string };

/**
 * A private row's key holds its company's id, so the next team's own content can never match it.
 * Two companies' rows never share a key, so moving them can't collide.
 */
async function moveKeyedRows(tx: TransactionClient, { from, to }: Move): Promise<void> {
  await tx.$executeRaw`
    UPDATE library_chapters SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `;

  await tx.$executeRaw`
    UPDATE library_lessons SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `;

  await tx.$executeRaw`
    UPDATE skills SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `;

  await tx.$executeRaw`
    UPDATE sources SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `;

  await tx.$executeRaw`
    UPDATE media_assets SET organization_id = ${to}::uuid, reuse_key = replace(reuse_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `;
}

/**
 * Plans nobody can open are put away, and come back paused, so nobody has more than they may study.
 * Returns whose they are.
 */
async function movePlans(
  tx: TransactionClient,
  { from, hides, to }: Move & { hides: boolean },
): Promise<string[]> {
  const goals = await tx.goal.findMany({
    select: { id: true, userId: true },
    where: { organizationId: from, primaryCourse: TEAM_COURSE },
  });

  const goalIds = { in: goals.map((goal) => goal.id) };

  await tx.brandPerson.updateMany({
    data: { currentGoalId: null },
    where: { currentGoalId: goalIds },
  });

  await tx.userLearningProfile.updateMany({
    data: { activeGoalId: null },
    where: { activeGoalId: goalIds },
  });

  await tx.goal.updateMany({
    data: { organizationId: to, status: hides ? "archived" : "paused" },
    where: { id: goalIds },
  });

  return [...new Set(goals.map((goal) => goal.userId))];
}

/**
 * Someone who left before the page changed hands, or isn't back, gets nothing back either. The
 * team's content has to be the company's again first, since that's how their copies are found.
 */
async function endForAbsent(
  tx: TransactionClient,
  { organizationId, userIds }: { organizationId: string; userIds: readonly string[] },
): Promise<void> {
  const members = await tx.member.findMany({
    where: { organizationId, userId: { in: [...userIds] } },
  });

  const back = new Set(members.map((member) => member.userId));

  await endTeamStudy(tx, {
    organizationId,
    userIds: userIds.filter((userId) => !back.has(userId)),
  });
}

/**
 * Moves what a company's team kept to itself, and every change it made, to another company: to a
 * hidden one when its page changes hands (`hides`), since whoever owns a page can restore what's
 * archived and open every private lesson, and back when staff undo that.
 *
 * Nothing of `to`'s own is moved out of the way. To undo, move the newer team's content to a hidden
 * company of its own first, or the returning team would read it. Give the returning team its
 * memberships first too. Expire the tags it returns once the transaction is saved.
 */
export async function moveTeamContent(
  tx: TransactionClient,
  { from, hides, to }: Move & { hides: boolean },
): Promise<string[]> {
  const tags = await listCacheTags(tx, from);
  const data = { organizationId: to };

  const userIds = await movePlans(tx, { from, hides, to });

  await tx.item.updateMany({ data, where: questionsOf(from) });
  await moveKeyedRows(tx, { from, to });

  await tx.$executeRaw`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    WHERE organization_id = ${from}::uuid AND user_id IS NULL AND visibility = 'private'
  `;

  await tx.brandDocument.updateMany({ data, where: { audience: "team", organizationId: from } });
  await tx.contentFix.updateMany({ data, where: { organizationId: from } });

  if (!hides) {
    await endForAbsent(tx, { organizationId: to, userIds });
  }

  return tags;
}

/**
 * Deletes for good what `moveTeamContent` put away in a hidden company, with the copies of it in the
 * history of everyone who studied it. Once that's saved, expire the tags and delete the files
 * (`deleteTeamFiles`).
 */
export async function deleteTeamContent(
  tx: TransactionClient,
  organizationId: string,
): Promise<{ files: string[]; tags: string[] }> {
  const own = ownedBy(organizationId);
  const ofTeam = { ...TEAM_COURSE, organizationId };
  const tags = await listCacheTags(tx, organizationId);

  const [documents, goals, people] = await Promise.all([
    tx.brandDocument.findMany({ where: { audience: "team", organizationId, origin: "upload" } }),
    tx.goal.findMany({
      distinct: ["userId"],
      select: { userId: true },
      where: { organizationId, primaryCourse: TEAM_COURSE },
    }),
    // Someone on the team can have saved a lesson without starting its course.
    tx.brandHandoverPerson.findMany({
      select: { userId: true },
      where: { handover: { hiddenId: organizationId } },
    }),
  ]);

  const userIds = [...new Set([...goals, ...people].map(({ userId }) => userId))];
  await endTeamStudy(tx, { organizationId, userIds });
  await tx.contentFix.deleteMany({ where: { organizationId } });
  await tx.item.deleteMany({ where: questionsOf(organizationId) });
  await tx.lesson.deleteMany({ where: own });
  await tx.chapter.deleteMany({ where: own });
  await tx.course.deleteMany({ where: ofTeam });
  await tx.skill.deleteMany({ where: own });
  await tx.mediaAsset.deleteMany({ where: own });
  await tx.brandDocument.deleteMany({ where: { audience: "team", organizationId } });
  await tx.source.deleteMany({ where: own });

  return {
    files: documents.flatMap(({ replacementUrl, url }) => [url ?? [], replacementUrl ?? []].flat()),
    tags,
  };
}

/** Nothing opens these files anymore, so one that stays is reported, never undone. */
export async function deleteTeamFiles(files: readonly string[]): Promise<void> {
  await Promise.all(
    files.map(async (file) => {
      const { error } = await safeAsync(() => deleteUploadedBlob(file));

      if (error) {
        reportFailure("A company's private file stayed after its team's content was deleted", {
          error,
        });
      }
    }),
  );
}
