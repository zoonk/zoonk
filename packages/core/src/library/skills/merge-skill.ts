import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import {
  type LearnerSkill,
  type Lesson,
  type Skill,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLearnerModelCacheTag, getLibraryLessonCacheTag } from "../../cache/tags";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { SECOND_TAKE_KEY_WHERE, getSecondTakeSkillId } from "../second-takes/second-take-identity";
import { findSurvivingSkill } from "./_utils/find-surviving-skill";
import { lockSkillMerge } from "./_utils/lock-skill-merge";
import { sharesMergeScope } from "./skill-merge-scope";

export type SkillMergeResult =
  | { learners: number; status: "merged"; survivorId: string }
  | { status: "forbidden" | "invalid" | "notFound" | "unauthorized" };

type SkillPair = { duplicate: Skill; survivor: Skill };

function canMerge({ duplicate, survivor }: SkillPair): boolean {
  return (
    duplicate.id !== survivor.id &&
    duplicate.mergedIntoId === null &&
    sharesMergeScope(duplicate, survivor)
  );
}

function keepsDuplicateRow({
  duplicate,
  survivor,
}: {
  duplicate: LearnerSkill;
  survivor: LearnerSkill;
}) {
  return duplicate.reps > survivor.reps;
}

async function moveLearnerSkills(tx: TransactionClient, { duplicate, survivor }: SkillPair) {
  const rows = await tx.query.learnerSkills.findMany({ where: { skillId: duplicate.id } });

  const survivorRows = await tx.query.learnerSkills.findMany({
    where: { skillId: survivor.id, userId: { in: rows.map((row) => row.userId) } },
  });

  const survivorRowByUser = new Map(survivorRows.map((row) => [row.userId, row]));

  const replaced = rows.flatMap((row) => {
    const existing = survivorRowByUser.get(row.userId);
    return existing && keepsDuplicateRow({ duplicate: row, survivor: existing }) ? [existing] : [];
  });

  const dropped = rows.filter((row) => {
    const existing = survivorRowByUser.get(row.userId);
    return existing && !keepsDuplicateRow({ duplicate: row, survivor: existing });
  });

  const removedIds = [...replaced, ...dropped].map((row) => row.id);

  if (removedIds.length > 0) {
    await tx.execute(sql`
      UPDATE learner_skills kept SET helped_at = removed.helped_at
      FROM learner_skills removed
      WHERE removed.id = ANY(${sql.param(removedIds)}::uuid[])
        AND kept.user_id = removed.user_id
        AND kept.skill_id IN (${duplicate.id}::uuid, ${survivor.id}::uuid)
        AND kept.id <> removed.id
        AND removed.helped_at IS NOT NULL
        AND (kept.helped_at IS NULL OR kept.helped_at < removed.helped_at)
    `);
  }

  await tx
    .delete(tables.learnerSkills)
    .where(matching.learnerSkills({ id: { in: [...removedIds] } }));

  await tx
    .update(tables.learnerSkills)
    .set({ skillId: survivor.id })
    .where(eq(tables.learnerSkills.skillId, duplicate.id));

  return rows.map((row) => row.userId);
}

async function movePointers(tx: TransactionClient, { duplicate, survivor }: SkillPair) {
  const move = { skillId: survivor.id };

  await Promise.all([
    tx.update(tables.attempts).set(move).where(eq(tables.attempts.skillId, duplicate.id)),
    tx.update(tables.mistakes).set(move).where(eq(tables.mistakes.skillId, duplicate.id)),
    tx.execute(sql`
      UPDATE plan_items AS item
      SET skill_id = ${survivor.id}::uuid, updated_at = now(),
        facts = CASE WHEN item.kind IN ('lesson', 'chapter') AND item.facts->'subject' IS NULL
          AND origin.area IS NOT NULL
          THEN jsonb_set(COALESCE(item.facts, '{}'::jsonb), '{subject}',
            jsonb_build_object('area', origin.area, 'extra', origin.extra))
          ELSE item.facts END
      FROM plans p LEFT JOIN LATERAL (
        SELECT skill->>'area' AS area,
          COALESCE(skill->'extra' = 'true'::jsonb, false) AS extra
        FROM jsonb_array_elements(p.graph->'skills') skill
        WHERE skill->>'skillId' = ${duplicate.id}
        LIMIT 1
      ) origin ON true
      WHERE item.plan_id = p.id AND item.skill_id = ${duplicate.id}::uuid
    `),
    tx.update(tables.items).set(move).where(eq(tables.items.skillId, duplicate.id)),
    tx.update(tables.steps).set(move).where(eq(tables.steps.skillId, duplicate.id)),
  ]);
}

async function moveLinks(tx: TransactionClient, { duplicate, survivor }: SkillPair) {
  const [lessonLinks, chapterLinks, openingLinks, prerequisites, dependents] = await Promise.all([
    tx.query.lessonSkills.findMany({ where: { skillId: duplicate.id } }),
    tx.query.chapterSkills.findMany({ where: { skillId: duplicate.id } }),
    tx.query.openingLineSkills.findMany({ where: { skillId: duplicate.id } }),
    tx.query.skillPrerequisites.findMany({ where: { skillId: duplicate.id } }),
    tx.query.skillPrerequisites.findMany({ where: { prerequisiteId: duplicate.id } }),
  ]);

  const edges = [
    ...prerequisites.map((edge) => ({ prerequisiteId: edge.prerequisiteId, skillId: survivor.id })),
    ...dependents.map((edge) => ({ prerequisiteId: survivor.id, skillId: edge.skillId })),
  ].filter((edge) => edge.prerequisiteId !== edge.skillId);

  if (lessonLinks.length > 0) {
    await tx
      .insert(tables.lessonSkills)
      .values(lessonLinks.map((link) => ({ lessonId: link.lessonId, skillId: survivor.id })))
      .onConflictDoNothing();
  }

  if (chapterLinks.length > 0) {
    await tx
      .insert(tables.chapterSkills)
      .values(chapterLinks.map((link) => ({ chapterId: link.chapterId, skillId: survivor.id })))
      .onConflictDoNothing();
  }

  if (openingLinks.length > 0) {
    await tx
      .insert(tables.openingLineSkills)
      .values(openingLinks.map((link) => ({ lineId: link.lineId, skillId: survivor.id })))
      .onConflictDoNothing();
  }

  if (edges.length > 0) {
    await tx.insert(tables.skillPrerequisites).values(edges).onConflictDoNothing();
  }

  await Promise.all([
    tx.delete(tables.lessonSkills).where(eq(tables.lessonSkills.skillId, duplicate.id)),
    tx.delete(tables.chapterSkills).where(eq(tables.chapterSkills.skillId, duplicate.id)),
    tx.delete(tables.openingLineSkills).where(eq(tables.openingLineSkills.skillId, duplicate.id)),
    tx
      .delete(tables.skillPrerequisites)
      .where(
        matching.skillPrerequisites({
          OR: [{ skillId: duplicate.id }, { prerequisiteId: duplicate.id }],
        }),
      ),
  ]);

  return lessonLinks.map((link) => link.lessonId);
}

type SecondTake = Pick<Lesson, "contentStatus" | "id" | "identityKey" | "setAsideAt">;

const SECOND_TAKE_SELECT = {
  columns: { contentStatus: true, id: true, identityKey: true, setAsideAt: true },
} as const;

/** Each company has a second take of its own for a skill, so each pair moves apart. */
async function moveSecondTakes(tx: TransactionClient, { duplicate, survivor }: SkillPair) {
  const { language } = survivor;

  const linked = await tx.query.lessons.findMany({
    ...SECOND_TAKE_SELECT,
    where: { AND: [SECOND_TAKE_KEY_WHERE], language, skills: { skillId: duplicate.id } },
  });

  const takes = linked
    .filter(({ identityKey }) => getSecondTakeSkillId(identityKey) === duplicate.id)
    .map((take) => ({ take, to: take.identityKey.replace(duplicate.id, survivor.id) }));

  if (takes.length === 0) {
    return;
  }

  const kept = await tx.query.lessons.findMany({
    ...SECOND_TAKE_SELECT,
    where: { identityKey: { in: takes.map(({ to }) => to) }, language },
  });

  await Promise.all(
    takes.map(({ take, to }) =>
      moveSecondTake(tx, { kept: kept.find((row) => row.identityKey === to), take, to }),
    ),
  );
}

async function moveSecondTake(
  tx: TransactionClient,
  { kept, take, to }: { kept: SecondTake | undefined; take: SecondTake; to: string },
) {
  const from = take.identityKey;

  if (!kept) {
    foundRow(
      await tx
        .update(tables.lessons)
        .set({ identityKey: to })
        .where(eq(tables.lessons.id, take.id))
        .returning({ id: tables.lessons.id }),
    );

    return;
  }

  if (!isUsable(take) || isUsable(kept)) {
    foundRow(
      await tx
        .update(tables.lessons)
        .set({ setAsideAt: take.setAsideAt ?? new Date() })
        .where(eq(tables.lessons.id, take.id))
        .returning({ id: tables.lessons.id }),
    );

    return;
  }

  // Keys are unique per language, so the two lessons trade keys through a third.
  foundRow(
    await tx
      .update(tables.lessons)
      .set({ identityKey: `${from}:swap` })
      .where(eq(tables.lessons.id, take.id))
      .returning({ id: tables.lessons.id }),
  );

  foundRow(
    await tx
      .update(tables.lessons)
      .set({ identityKey: from, setAsideAt: kept.setAsideAt ?? new Date() })
      .where(eq(tables.lessons.id, kept.id))
      .returning({ id: tables.lessons.id }),
  );

  foundRow(
    await tx
      .update(tables.lessons)
      .set({ identityKey: to })
      .where(eq(tables.lessons.id, take.id))
      .returning({ id: tables.lessons.id }),
  );
}

function isUsable(lesson: Pick<Lesson, "contentStatus" | "setAsideAt">): boolean {
  return lesson.contentStatus !== "failed" && !lesson.setAsideAt;
}

async function mergeInto(pair: SkillPair) {
  return db.transaction(async (tx) => {
    await lockSkillMerge(tx, { duplicateId: pair.duplicate.id, survivorId: pair.survivor.id });

    const [duplicate, survivor] = await Promise.all([
      tx.query.skills.findFirst({ where: { id: pair.duplicate.id } }).then(foundRow),
      tx.query.skills.findFirst({ where: { id: pair.survivor.id } }).then(foundRow),
    ]);

    if (!canMerge({ duplicate, survivor }) || survivor.mergedIntoId !== null) {
      throw new Error("A skill was merged meanwhile; try the merge again.");
    }

    await moveSecondTakes(tx, pair);
    const userIds = await moveLearnerSkills(tx, pair);

    await movePointers(tx, pair);
    const lessonIds = await moveLinks(tx, pair);

    await tx.execute(
      sql`SELECT move_school_skill(${pair.duplicate.id}::uuid, ${pair.survivor.id}::uuid)`,
    );

    await tx
      .update(tables.skills)
      .set({ mergedIntoId: pair.survivor.id })
      .where(
        matching.skills({ OR: [{ id: pair.duplicate.id }, { mergedIntoId: pair.duplicate.id }] }),
      );

    return { lessonIds, userIds };
  });
}

export async function mergeSkillForAdmin({
  approval,
  duplicateId,
  survivorId,
}: {
  approval?: PasskeyAssertion;
  duplicateId: string;
  survivorId: string;
}): Promise<SkillMergeResult | StaffWriteHold> {
  const gate = await approveStaffWrite({
    approval,
    write: { duplicateId, kind: "mergeSkill", survivorId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(duplicateId) || !isUuid(survivorId)) {
    return { status: "notFound" };
  }

  const [duplicate, survivor] = await Promise.all([
    db.query.skills.findFirst({ where: { id: duplicateId } }),
    findSurvivingSkill(survivorId),
  ]);

  if (!duplicate || !survivor) {
    return { status: "notFound" };
  }

  const pair = { duplicate, survivor };

  if (!canMerge(pair)) {
    return { status: "invalid" };
  }

  const { lessonIds, userIds } = await mergeInto(pair);

  revalidateCourseContent([
    ...userIds.map((userId) => getLearnerModelCacheTag(userId)),
    ...lessonIds.map((lessonId) => getLibraryLessonCacheTag(lessonId)),
  ]);

  return { learners: userIds.length, status: "merged", survivorId: pair.survivor.id };
}
