import "server-only";
import { and, eq } from "@zoonk/db";
import { owePictureRemoval } from "../publish/page-removal";
import { changeOwnPage } from "./_utils/change-own-page";
import { SECTION_TABLES, shownAbout, wordsAbout } from "./_utils/page-writes";
import { type PageSection } from "./inputs";

/**
 * Takes one thing off for good, and out of whatever it was tied to. What they learned here goes back
 * to never having been chosen. One that's gone already answers the same.
 */
export async function removePageRow({ id, section }: { id: string; section: PageSection }) {
  return changeOwnPage(
    { about: [wordsAbout(id), shownAbout(id)], input: null },
    async ({ tx, userId }) => {
      const table = SECTION_TABLES[section];

      if (section === "projects") {
        const project = await tx.query.projects.findFirst({
          columns: { imageUrl: true },
          where: { id, userId },
        });

        await owePictureRemoval(tx, { pictures: [project?.imageUrl ?? null], userId });
      }

      const removed = await tx
        .delete(table)
        .where(and(eq(table.id, id), eq(table.userId, userId)))
        .returning({ id: table.id });

      return { changed: removed.length > 0, id, status: "saved" };
    },
  );
}
