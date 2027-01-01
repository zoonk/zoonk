import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import "server-only";
import { type TransactionClient, asc, db } from "@zoonk/db";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { toLessonIcon } from "../../library/icons/to-lesson-icon";
import { defineTeamsRead } from "../access/define-teams-capability";

function findDrawn(client: TransactionClient, names: readonly string[]) {
  return client.query.lessonIcons.findMany({
    columns: { id: true, name: true, smallUrl: true, url: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { name: { in: [...names] }, status: "completed" },
  });
}

/** Null for a name that isn't offered: a company never puts a word of its own in the library everybody shares. */
export async function findOfferedPicture(
  tx: TransactionClient,
  name: string,
): Promise<string | null> {
  const [icon] = LIBRARY_PICTURES.has(name) ? await findDrawn(tx, [name]) : [];
  return icon?.id ?? null;
}

/**
 * What a course's picture can be.
 *
 * @lintignore The page that changes a course's picture reads it.
 */
export const listPictures = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPictures",
  needs: "writes",
  output: z.array(z.object({ name: z.string(), picture: lessonIconSchema })),
  reach: "company",
  run: async () => {
    const icons = await findDrawn(db, [...LIBRARY_PICTURES]);

    return icons.flatMap(({ name, ...urls }) => {
      const picture = toLessonIcon(urls);
      return picture ? [{ name, picture }] : [];
    });
  },
  tool: false,
});
