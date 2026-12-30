import "server-only";
import {
  type Filter,
  type Goal,
  type TransactionClient,
  eq,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { deleteUploadedBlob } from "../../library/sources/upload-blob";
import { TEAM_COURSE, endTeamStudy, ownedByTeam } from "./_utils/end-team-study";

const onlyId = { columns: { id: true } } as const;

function questionsOf(organizationId: string) {
  return {
    OR: [{ teamOnly: true }, { skill: ownedByTeam(organizationId) }],
    organizationId,
  } satisfies Filter<"items">;
}

/** Cached lessons name the company they're for, and whoever reads one is checked against that. */
async function listCacheTags(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const [courses, chapters, lessons] = await Promise.all([
    tx.query.courses.findMany({ ...onlyId, where: { ...TEAM_COURSE, organizationId } }),
    tx.query.chapters.findMany({ ...onlyId, where: ownedByTeam(organizationId) }),
    tx.query.lessons.findMany({ ...onlyId, where: ownedByTeam(organizationId) }),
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
  await tx.execute(sql`
    UPDATE library_chapters SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `);

  await tx.execute(sql`
    UPDATE library_lessons SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `);

  await tx.execute(sql`
    UPDATE skills SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `);

  await tx.execute(sql`
    UPDATE sources SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `);

  await tx.execute(sql`
    UPDATE media_assets SET organization_id = ${to}::uuid, reuse_key = replace(reuse_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `);
}

/**
 * Plans nobody can open are put away. The ones their learners had archived or completed come back so,
 * and the others paused, so nobody has more than they may study.
 * Returns whose they are.
 */
async function movePlans(
  tx: TransactionClient,
  { from, hides, to }: Move & { hides: boolean },
): Promise<string[]> {
  const goals = await tx.query.goals.findMany({
    columns: { id: true, status: true, userId: true },
    where: { organizationId: from, primaryCourse: TEAM_COURSE },
  });

  const idsWith = (status: Goal["status"]) =>
    goals.flatMap((goal) => (goal.status === status ? [goal.id] : []));

  const goalIds = { in: goals.map((goal) => goal.id) };

  await tx
    .update(tables.brandPeople)
    .set({ currentGoalId: null })
    .where(matching.brandPeople({ currentGoalId: goalIds }));

  await tx
    .update(tables.userLearningProfiles)
    .set({ activeGoalId: null })
    .where(matching.userLearningProfiles({ activeGoalId: goalIds }));

  if (hides) {
    await tx
      .update(tables.brandHandovers)
      .set({ archivedGoalIds: idsWith("archived"), completedGoalIds: idsWith("completed") })
      .where(eq(tables.brandHandovers.hiddenId, to));
  }

  await tx
    .update(tables.goals)
    .set({ organizationId: to, status: hides ? "archived" : "paused" })
    .where(matching.goals({ id: goalIds }));

  const handover = hides
    ? null
    : await tx.query.brandHandovers.findFirst({ where: { hiddenId: from } });

  if (handover) {
    await tx
      .update(tables.goals)
      .set({ status: "archived" })
      .where(matching.goals({ id: { in: handover.archivedGoalIds }, organizationId: to }));

    await tx
      .update(tables.goals)
      .set({ status: "completed" })
      .where(matching.goals({ id: { in: handover.completedGoalIds }, organizationId: to }));
  }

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
  const members = await tx.query.members.findMany({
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

  await tx
    .update(tables.items)
    .set(data)
    .where(matching.items(questionsOf(from)));

  await moveKeyedRows(tx, { from, to });

  await tx.execute(sql`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    WHERE organization_id = ${from}::uuid AND user_id IS NULL AND visibility = 'private'
  `);

  await tx
    .update(tables.brandDocuments)
    .set(data)
    .where(matching.brandDocuments({ audience: "team", organizationId: from }));

  await tx
    .update(tables.contentFixes)
    .set(data)
    .where(eq(tables.contentFixes.organizationId, from));

  await tx
    .update(tables.brandAttachments)
    .set(data)
    .where(eq(tables.brandAttachments.organizationId, from));

  await tx
    .update(tables.brandDraftAsks)
    .set(data)
    .where(eq(tables.brandDraftAsks.organizationId, from));

  await tx
    .update(tables.brandLessonDrafts)
    .set(data)
    .where(eq(tables.brandLessonDrafts.organizationId, from));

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
  const own = ownedByTeam(organizationId);
  const ofTeam = { ...TEAM_COURSE, organizationId } satisfies Filter<"courses">;
  const tags = await listCacheTags(tx, organizationId);

  const [documents, goals, people] = await Promise.all([
    tx.query.brandDocuments.findMany({
      where: { audience: "team", organizationId, origin: "upload" },
    }),
    tx
      .selectDistinct({ userId: tables.goals.userId })
      .from(tables.goals)
      .where(matching.goals({ organizationId, primaryCourse: TEAM_COURSE })),
    // Someone on the team can have saved a lesson without starting its course.
    tx.query.brandHandoverPeople.findMany({
      columns: { userId: true },
      where: { handover: { hiddenId: organizationId } },
    }),
  ]);

  const userIds = [...new Set([...goals, ...people].map(({ userId }) => userId))];
  await endTeamStudy(tx, { organizationId, userIds });

  await tx
    .delete(tables.contentFixes)
    .where(eq(tables.contentFixes.organizationId, organizationId));

  const attachments = await tx
    .delete(tables.brandAttachments)
    .where(eq(tables.brandAttachments.organizationId, organizationId))
    .returning();

  const asks = await tx
    .delete(tables.brandDraftAsks)
    .where(eq(tables.brandDraftAsks.organizationId, organizationId))
    .returning();

  await tx
    .delete(tables.brandLessonDrafts)
    .where(eq(tables.brandLessonDrafts.organizationId, organizationId));

  await tx.delete(tables.items).where(matching.items(questionsOf(organizationId)));
  await tx.delete(tables.lessons).where(matching.lessons(own));
  await tx.delete(tables.chapters).where(matching.chapters(own));
  await tx.delete(tables.courses).where(matching.courses(ofTeam));
  await tx.delete(tables.skills).where(matching.skills(own));
  await tx.delete(tables.mediaAssets).where(matching.mediaAssets(own));

  await tx
    .delete(tables.brandDocuments)
    .where(matching.brandDocuments({ audience: "team", organizationId }));

  await tx.delete(tables.sources).where(matching.sources(own));

  return {
    files: [
      ...documents.flatMap(({ replacementUrl, url }) => [url ?? [], replacementUrl ?? []].flat()),
      ...asks.flatMap(({ recordingUrl }) => recordingUrl ?? []),
      ...attachments.flatMap(({ clipUrl, url }) => [url, clipUrl ?? []].flat()),
    ],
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
