import "server-only";
import { type Filter, type TransactionClient, and, executeSql, or, sql } from "@zoonk/db";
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

/** What only one company's team may open, by the columns every kind of content shares. */
function ownedBy(organizationId: string) {
  return { organizationId, ownerId: null, visibility: "private" } as const;
}

function questionsOf(organizationId: string): Filter<"Item"> {
  return (item) =>
    and(
      item.organizationId.eq(organizationId),
      or(item.teamOnly.eq(true), item.skill.some(ownedBy(organizationId))),
    );
}

/** Cached lessons name the company they're for, and whoever reads one is checked against that. */
async function listCacheTags(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const [courses, chapters, lessons] = await Promise.all([
    tx.orm.public.Course.where({ ...TEAM_COURSE, organizationId })
      .select("id")
      .all(),
    tx.orm.public.Chapter.where(ownedBy(organizationId)).select("id").all(),
    tx.orm.public.Lesson.where(ownedBy(organizationId)).select("id").all(),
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
  await executeSql(
    sql`
    UPDATE library_chapters SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE library_lessons SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE skills SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE sources SET organization_id = ${to}::uuid, identity_key = replace(identity_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE media_assets SET organization_id = ${to}::uuid, reuse_key = replace(reuse_key, ${from}, ${to})
    WHERE organization_id = ${from}::uuid AND owner_id IS NULL AND visibility = 'private'
  `,
    tx,
  );
}

/**
 * Plans nobody can open are put away, and come back paused, so nobody has more than they may study.
 * Returns whose they are.
 */
async function movePlans(
  tx: TransactionClient,
  { from, hides, to }: Move & { hides: boolean },
): Promise<string[]> {
  const goals = await tx.orm.public.Goal.where((row) =>
    and(row.organizationId.eq(from), row.primaryCourse.some(TEAM_COURSE)),
  )
    .select("id", "userId")
    .all();

  const goalIds = goals.map((goal) => goal.id);

  await tx.orm.public.BrandPerson.where((person) =>
    person.currentGoalId.in(goalIds),
  ).updateAndCount({ currentGoalId: null });

  await tx.orm.public.UserLearningProfile.where((profile) =>
    profile.activeGoalId.in(goalIds),
  ).updateAndCount({ activeGoalId: null });

  await tx.orm.public.Goal.where((goal) => goal.id.in(goalIds)).updateAndCount({
    organizationId: to,
    status: hides ? "archived" : "paused",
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
  const members = await tx.orm.public.Member.where((row) =>
    and(row.organizationId.eq(organizationId), row.userId.in([...userIds])),
  ).all();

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

  await tx.orm.public.Item.where(questionsOf(from)).updateAndCount(data);
  await moveKeyedRows(tx, { from, to });

  await executeSql(
    sql`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    WHERE organization_id = ${from}::uuid AND user_id IS NULL AND visibility = 'private'
  `,
    tx,
  );

  await tx.orm.public.BrandDocument.where({
    audience: "team",
    organizationId: from,
  }).updateAndCount(data);

  await tx.orm.public.ContentFix.where({ organizationId: from }).updateAndCount(data);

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
    tx.orm.public.BrandDocument.where({ audience: "team", organizationId, origin: "upload" }).all(),
    tx.orm.public.Goal.where({ organizationId })
      .where((goal) => goal.primaryCourse.some(TEAM_COURSE))
      .select("userId")
      .distinct("userId")
      .all(),
    // Someone on the team can have saved a lesson without starting its course.
    tx.orm.public.BrandHandoverPerson.where((row) =>
      row.handover.some((handover) => handover.hiddenId.eq(organizationId)),
    )
      .select("userId")
      .all(),
  ]);

  const userIds = [...new Set([...goals, ...people].map(({ userId }) => userId))];
  await endTeamStudy(tx, { organizationId, userIds });
  await tx.orm.public.ContentFix.where({ organizationId }).deleteAndCount();
  await tx.orm.public.Item.where(questionsOf(organizationId)).deleteAndCount();
  await tx.orm.public.Lesson.where(own).deleteAndCount();
  await tx.orm.public.Chapter.where(own).deleteAndCount();
  await tx.orm.public.Course.where(ofTeam).deleteAndCount();
  await tx.orm.public.Skill.where(own).deleteAndCount();
  await tx.orm.public.MediaAsset.where(own).deleteAndCount();
  await tx.orm.public.BrandDocument.where({ audience: "team", organizationId }).deleteAndCount();
  await tx.orm.public.Source.where(own).deleteAndCount();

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
