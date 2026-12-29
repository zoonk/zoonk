import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { changeOwnPage } from "./_utils/change-own-page";
import { findNextPosition, hasRoom, ownedRow, wordsAbout } from "./_utils/page-writes";
import { editedWords, wordsOf } from "./_utils/shown-words";
import { claimSkillRows, ownsWork, setSkillWork } from "./_utils/skill-rows";
import { type NewSkill, type SkillInput } from "./inputs";

/** One they typed already, under the same id or the same words. */
async function findSameSkill(
  tx: TransactionClient,
  { id, name, userId }: { id: string; name: string; userId: string },
) {
  const skills = await tx.query.profileSkills.findMany({ where: { userId } });
  const words = normalizeString(name);

  return skills.find(
    (skill) => skill.id === id || (skill.name !== null && normalizeString(skill.name) === words),
  );
}

export async function addPageSkill({ id, ...input }: NewSkill) {
  const { name, projectIds, roleIds } = input;

  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const same = await findSameSkill(tx, { id, name, userId });

    if (same) {
      return { changed: false, id: same.id, status: "saved" };
    }

    if (!(await hasRoom(tx, { section: "skills", userId }))) {
      return { status: "full" };
    }

    if (!(await ownsWork(tx, { projectIds, roleIds, userId }))) {
      return { status: "notFound" };
    }

    const position = await findNextPosition(tx, { section: "skills", userId });

    const [added] = await tx
      .insert(tables.profileSkills)
      .values({ id, isShown: true, name, position, userId })
      .onConflictDoNothing()
      .returning({ id: tables.profileSkills.id });

    if (!added) {
      return { status: "notFound" };
    }

    await setSkillWork(tx, { projectIds, roleIds, skillId: id });
    return { changed: true, id, shows: wordsOf("skills", { id, name }), status: "saved" };
  });
}

/** Where a skill shows, and its name when they typed it. */
export async function savePageSkill({ id, input }: { id: string; input: SkillInput }) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const { name, projectIds, roleIds } = input;

    const isTheirs =
      (await ownsWork(tx, { projectIds, roleIds, userId })) &&
      (await claimSkillRows(tx, { ids: [id], userId }));

    const skill = isTheirs
      ? await tx.query.profileSkills.findFirst({ where: ownedRow({ id, userId }) })
      : null;

    if (!skill) {
      return { status: "notFound" };
    }

    const isRenamed = name !== undefined && skill.name !== null && skill.name !== name;

    if (isRenamed) {
      await tx.update(tables.profileSkills).set({ name }).where(eq(tables.profileSkills.id, id));
    }

    const isMoved = await setSkillWork(tx, { projectIds, roleIds, skillId: id });

    return {
      changed: isRenamed || isMoved,
      id,
      shows: isRenamed ? editedWords("skills", { next: { name }, row: skill }) : [],
      status: "saved",
    };
  });
}
