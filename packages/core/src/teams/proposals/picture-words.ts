import "server-only";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { drawingOfScreens } from "../../library/drawings/drawing-of-screens";
import { type Proposal } from "./find-proposal";

export const pictureWordsSchema = z.array(z.object({ after: z.string(), before: z.string() }));

export type PictureWords = z.infer<typeof pictureWordsSchema>;

/** What each lesson's picture says instead. Its screens tell only the words around it. */
export async function readPictureWords(
  tx: TransactionClient,
  { fixes }: Pick<Proposal, "fixes">,
): Promise<ReadonlyMap<string, PictureWords>> {
  const pairs = fixes
    .flatMap(({ changes }) => changes)
    .flatMap((change) => {
      if (change.op !== "setScreens") {
        return [];
      }

      const [before, after] = [change.before, change.after].map(({ screens }) =>
        drawingOfScreens(screens),
      );

      return before && after && before !== after ? [{ after, before, lessonId: change.id }] : [];
    });

  if (pairs.length === 0) {
    return new Map();
  }

  const drawings = await tx.query.lessonDrawings.findMany({
    columns: { id: true, words: true },
    where: { id: { in: pairs.flatMap(({ after, before }) => [after, before]) } },
  });

  const said = new Map(
    drawings.map(({ id, words }) => [id, drawnLessonSchema.parse(words).drawn ?? {}]),
  );

  return new Map(
    pairs.map(({ after, before, lessonId }) => {
      const [was, is] = [said.get(before) ?? {}, said.get(after) ?? {}];

      const words = [...new Set([...Object.keys(was), ...Object.keys(is)])]
        .map((label) => ({ after: is[label] ?? label, before: was[label] ?? label }))
        .filter((word) => word.after !== word.before);

      return [lessonId, words];
    }),
  );
}
