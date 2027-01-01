import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { draftReportSchema } from "./contract";

const REMOVED = "- ";
const ADDED = "+ ";
/** A bracket or a short word is on every page. */
const LEAST_CHARACTERS = 6;

const listLines = (text: string) => text.split(/\r?\n/u).map((line) => line.trim());

/** What a page said before and doesn't now. `change` is what `summarizeTextChange` writes. */
function listGone(change: string): string[] {
  const lines = change.split("\n");

  const said = (mark: string) =>
    lines.filter((line) => line.startsWith(mark)).map((line) => line.slice(mark.length).trim());

  const added = new Set(said(ADDED));
  return said(REMOVED).filter((line) => line.length >= LEAST_CHARACTERS && !added.has(line));
}

/** The lines of a lesson that are among `gone`, whole, as code and commands are quoted. */
export function findQuoted(contents: readonly unknown[], gone: readonly string[]): string[] {
  const said = new Set(collectJsonStrings(contents).flatMap((text) => listLines(text)));
  return gone.filter((line) => said.has(line));
}

/**
 * The lines of a lesson that a change to its page took away.
 *
 * @internal
 */
export const findGone = ({ change, contents }: { change: string; contents: readonly unknown[] }) =>
  findQuoted(contents, listGone(change));

/**
 * Notes, on each lesson of a page our AI wrote from a source, the lines it quotes that the source
 * no longer has. Nothing live changes: its team reads it on the course, and decides.
 */
export async function noteGoneLines({
  change,
  organizationId,
  sourceId,
}: {
  change: string;
  organizationId: string;
  sourceId: string;
}): Promise<void> {
  const lessons = await db.query.lessons.findMany({
    columns: { id: true },
    where: { contentStatus: "completed", organizationId, sources: { sourceId } },
    with: { steps: { columns: { content: true }, where: CURRENT_STEPS } },
  });

  const quoting = lessons.flatMap(({ id, steps }) => {
    const quoted = findGone({ change, contents: steps.map(({ content }) => content) });

    return quoted.length > 0 ? [{ id, quoted }] : [];
  });

  await Promise.all(
    quoting.map(async ({ id: lessonId, quoted }) => {
      const ask = await db.query.brandDraftAsks.findFirst({
        columns: { id: true, report: true },
        orderBy: { createdAt: "desc" },
        where: { kind: "lesson", lessonId, organizationId, state: "ready" },
      });

      const report = ask && draftReportSchema.parse(ask.report ?? {});

      if (ask && report) {
        await db
          .update(tables.brandDraftAsks)
          .set({ report: { ...report, gone: [...new Set([...report.gone, ...quoted])] } })
          .where(eq(tables.brandDraftAsks.id, ask.id));
      }
    }),
  );

  if (quoting.length > 0) {
    revalidateCacheTags([brandTeamTag(organizationId)]);
  }
}
