import "server-only";
import { eq, matching, tables } from "@zoonk/db";
import { readSocialLink } from "@zoonk/utils/social-links";
import { changeOwnPage } from "./_utils/change-own-page";
import { findNextPosition, hasRoom, ownedRow, wordsAbout } from "./_utils/page-writes";
import { editedWords, wordsOf } from "./_utils/shown-words";
import { type LinkInput, type NewLink } from "./inputs";

/** A network's address is kept one way, without tracking, so one account is never there twice. */
function toAddress(url: string): string {
  return readSocialLink(url)?.url ?? url;
}

export async function addPageLink({ id, url }: NewLink) {
  return changeOwnPage({ about: [wordsAbout(id)], input: url }, async ({ tx, userId }) => {
    const address = toAddress(url);

    const same = await tx.query.profileLinks.findFirst({
      where: { OR: [{ id }, { url: address }], userId },
    });

    if (same) {
      return { changed: false, id: same.id, status: "saved" };
    }

    if (!(await hasRoom(tx, { section: "links", userId }))) {
      return { status: "full" };
    }

    const position = await findNextPosition(tx, { section: "links", userId });

    const [added] = await tx
      .insert(tables.profileLinks)
      .values({ id, isShown: true, position, url: address, userId })
      .onConflictDoNothing()
      .returning({ id: tables.profileLinks.id });

    return added
      ? { changed: true, id, shows: wordsOf("links", { id, url: address }), status: "saved" }
      : { status: "notFound" };
  });
}

export async function savePageLink({ id, input }: { id: string; input: LinkInput }) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const url = toAddress(input.url);
    const link = await tx.query.profileLinks.findFirst({ where: ownedRow({ id, userId }) });

    if (!link) {
      return { status: "notFound" };
    }

    if (link.url === url) {
      return { changed: false, id, status: "saved" };
    }

    // The one that has this address already gives way to the one being edited.
    await tx.delete(tables.profileLinks).where(matching.profileLinks({ url, userId }));
    await tx.update(tables.profileLinks).set({ url }).where(eq(tables.profileLinks.id, id));

    return {
      changed: true,
      id,
      shows: editedWords("links", { next: { url }, row: link }),
      status: "saved",
    };
  });
}
