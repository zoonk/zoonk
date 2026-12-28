import "server-only";
import { and, eq } from "@zoonk/db";
import { dropPicture } from "../pictures/_utils/drop-picture";
import { changeOwnPage } from "./_utils/change-own-page";
import { SECTION_TABLES, shownAbout, wordsAbout } from "./_utils/page-writes";
import { type PageSection } from "./inputs";

/**
 * Takes one thing off for good, and out of whatever it was tied to. What they learned here goes back
 * to never having been chosen. One that's gone already answers the same.
 */
export async function removePageRow({ id, section }: { id: string; section: PageSection }) {
  const picture: { url: string | null } = { url: null };

  const result = await changeOwnPage(
    { about: [wordsAbout(id), shownAbout(id)], input: null },
    async ({ tx, userId }) => {
      const table = SECTION_TABLES[section];

      if (section === "projects") {
        const project = await tx.query.projects.findFirst({
          columns: { imageUrl: true },
          where: { id, userId },
        });

        picture.url = project?.imageUrl ?? null;
      }

      const removed = await tx
        .delete(table)
        .where(and(eq(table.id, id), eq(table.userId, userId)))
        .returning({ id: table.id });

      return { changed: removed.length > 0, id, status: "saved" };
    },
  );

  if (picture.url && result.status === "saved") {
    await dropPicture(picture.url);
  }

  return result;
}
