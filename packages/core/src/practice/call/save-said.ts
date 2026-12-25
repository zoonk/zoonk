import { type OwnDb } from "../../teams/access/own-db";
import { type OpenRun, type RunLine } from "../practice-run";

/**
 * What a browser heard them say, which are words and never marks. It takes the place of what our writer gave
 * them, since a voice starts by itself and may be cut short.
 */
export async function saveSaid({
  db,
  open: { lines, run },
  words,
}: {
  db: OwnDb;
  open: OpenRun;
  words: string;
}): Promise<RunLine[]> {
  const last = lines.at(-1);

  if (!last || words === "" || last.words === words) {
    return lines;
  }

  if (last.side === "other") {
    // What they opened with is ours whole, and a call that goes on says it again.
    if (last.position === 0) {
      return lines;
    }

    await db.practiceLine.updateMany({ data: { words }, where: { id: last.id } });
    return [...lines.slice(0, -1), { ...last, words }];
  }

  const said = await db.practiceLine.create({
    data: { mood: run.mood, position: last.position + 1, runId: run.id, side: "other", words },
  });

  return [...lines, { ...said, heard: null }];
}
