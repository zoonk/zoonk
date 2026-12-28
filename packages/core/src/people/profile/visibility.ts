import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { type PageWrite, type PageWriter, changeOwnPage } from "./_utils/change-own-page";
import { SECTION_TABLES, differs, ownedRow, shownAbout } from "./_utils/page-writes";
import { wordsOf } from "./_utils/shown-words";
import { claimSkillRows } from "./_utils/skill-rows";
import { type PageVisibilityInput } from "./inputs";

/**
 * A passed test takes the place of the words they had typed for it: their order and the work they
 * showed in stay, under the course's own name.
 */
async function takePlace(
  tx: TransactionClient,
  { id, replacesId, userId }: { id: string; replacesId: string; userId: string },
): Promise<boolean> {
  const typed = await tx.query.profileSkills.findFirst({
    where: { certificateId: { isNull: true }, id: replacesId, userId },
    with: { uses: true },
  });

  if (!typed) {
    return false;
  }

  if (typed.uses.length > 0) {
    await tx
      .insert(tables.profileSkillUses)
      .values(typed.uses.map(({ projectId, roleId }) => ({ projectId, roleId, skillId: id })))
      .onConflictDoNothing();
  }

  await tx
    .update(tables.profileSkills)
    .set({ position: typed.position })
    .where(eq(tables.profileSkills.id, id));

  await tx.delete(tables.profileSkills).where(eq(tables.profileSkills.id, typed.id));
  return true;
}

/** Showing a skill shows what their own page says about it, the test they passed included. */
async function setSkillVisibility(
  { id, isShown, replacesId }: PageVisibilityInput,
  { tx, userId }: PageWriter,
): Promise<PageWrite> {
  if (!(await claimSkillRows(tx, { ids: [id], userId }))) {
    return { status: "notFound" };
  }

  const skill = await tx.query.profileSkills.findFirst({
    where: ownedRow({ id, userId }),
    with: { certificate: { columns: { testedAt: true, title: true } } },
  });

  if (!skill) {
    return { status: "notFound" };
  }

  const replaced =
    replacesId !== undefined && skill.certificateId !== null
      ? await takePlace(tx, { id, replacesId, userId })
      : false;

  const next = { isShown, showsTest: isShown && Boolean(skill.certificate?.testedAt) };

  if (differs(skill, next)) {
    await tx.update(tables.profileSkills).set(next).where(eq(tables.profileSkills.id, id));
    const name = skill.name ?? skill.certificate?.title ?? null;
    const shows = isShown && !skill.isShown ? wordsOf("skills", { id, name }) : [];
    return { changed: true, id, shows, status: "saved" };
  }

  return { changed: replaced, id, status: "saved" };
}

async function setInterestVisibility(
  { id, isOnProductPage, isShown }: PageVisibilityInput,
  { tx, userId }: PageWriter,
): Promise<PageWrite> {
  const interest = await tx.query.interests.findFirst({ where: ownedRow({ id, userId }) });

  if (!interest) {
    return { status: "notFound" };
  }

  const onProductPage = interest.productId !== null && (isOnProductPage ?? interest.onProductPage);

  const next = { isShown, onProductPage };

  if (!differs(interest, next)) {
    return { changed: false, id, status: "saved" };
  }

  await tx.update(tables.interests).set(next).where(eq(tables.interests.id, id));
  const shows = isShown && !interest.isShown ? wordsOf("interests", interest) : [];
  return { changed: true, id, shows, status: "saved" };
}

/** Its row, read under the lock, with the words that showing it shows. */
async function findShowable({
  id,
  section,
  writer: { tx, userId },
}: {
  id: string;
  section: "links" | "projects" | "roles";
  writer: PageWriter;
}) {
  const where = ownedRow({ id, userId });

  if (section === "links") {
    const link = await tx.query.profileLinks.findFirst({ where });
    return link && { isShown: link.isShown, words: wordsOf(section, link) };
  }

  if (section === "projects") {
    const project = await tx.query.projects.findFirst({ where });
    return project && { isShown: project.isShown, words: wordsOf(section, project) };
  }

  const role = await tx.query.profileRoles.findFirst({ where });
  return role && { isShown: role.isShown, words: wordsOf(section, role) };
}

/** One thing's switch. It never carries words, so a late answer can't bring back what they hid. */
export async function setPageVisibility(input: PageVisibilityInput) {
  const { id, isShown, section } = input;

  return changeOwnPage({ about: [shownAbout(id)], input }, async (writer) => {
    if (section === "skills") {
      return setSkillVisibility(input, writer);
    }

    if (section === "interests") {
      return setInterestVisibility(input, writer);
    }

    const row = await findShowable({ id, section, writer });

    if (!row) {
      return { status: "notFound" };
    }

    if (row.isShown === isShown) {
      return { changed: false, id, status: "saved" };
    }

    const table = SECTION_TABLES[section];
    await writer.tx.update(table).set({ isShown }).where(eq(table.id, id));
    return { changed: true, id, shows: isShown ? row.words : [], status: "saved" };
  });
}
