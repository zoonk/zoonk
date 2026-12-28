import "server-only";
import { eq, tables } from "@zoonk/db";
import { type PageWriter, changeOwnPage } from "./_utils/change-own-page";
import { differs, findNextPosition, hasRoom, ownedRow, wordsAbout } from "./_utils/page-writes";
import { editedWords, wordsOf } from "./_utils/shown-words";
import { claimSkillRows, ownsWork, setProjectSkills } from "./_utils/skill-rows";
import { type NewProject, type ProjectInput } from "./inputs";

/** Its job and its skills are theirs too. */
async function canTie({ roleId, skillIds }: ProjectInput, { tx, userId }: PageWriter) {
  const ownsRole = await ownsWork(tx, { projectIds: [], roleIds: roleId ? [roleId] : [], userId });
  return ownsRole && claimSkillRows(tx, { ids: skillIds, userId });
}

export async function addPageProject({ id, ...input }: NewProject) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async (writer) => {
    const { tx, userId } = writer;
    const { skillIds, ...words } = input;
    const same = await tx.query.projects.findFirst({ where: ownedRow({ id, userId }) });

    if (same) {
      return { changed: false, id, status: "saved" };
    }

    if (!(await hasRoom(tx, { section: "projects", userId }))) {
      return { status: "full" };
    }

    if (!(await canTie(input, writer))) {
      return { status: "notFound" };
    }

    const position = await findNextPosition(tx, { section: "projects", userId });

    const [added] = await tx
      .insert(tables.projects)
      .values({ ...words, id, isShown: true, position, userId })
      .onConflictDoNothing()
      .returning({ id: tables.projects.id });

    if (!added) {
      return { status: "notFound" };
    }

    await setProjectSkills(tx, { projectId: id, skillIds });
    return { changed: true, id, shows: wordsOf("projects", { ...words, id }), status: "saved" };
  });
}

export async function savePageProject({ id, input }: { id: string; input: ProjectInput }) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async (writer) => {
    const { tx, userId } = writer;
    const { skillIds, ...words } = input;
    const project = await tx.query.projects.findFirst({ where: ownedRow({ id, userId }) });

    if (!project || !(await canTie(input, writer))) {
      return { status: "notFound" };
    }

    const changedWords = differs(project, words);

    if (changedWords) {
      await tx.update(tables.projects).set(words).where(eq(tables.projects.id, id));
    }

    const changedSkills = await setProjectSkills(tx, { projectId: id, skillIds });

    return {
      changed: changedWords || changedSkills,
      id,
      shows: editedWords("projects", { next: words, row: project }),
      status: "saved",
    };
  });
}
