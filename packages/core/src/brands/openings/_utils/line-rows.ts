import "server-only";
import {
  type OpeningLine,
  type TransactionClient,
  asc,
  db,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { OpeningSection } from "@zoonk/db/enums";
import { lockBrandProducts } from "../../../library/products/brand-lock";

export const OPENING_SECTIONS = Object.values(OpeningSection);

type OwnLine = Pick<OpeningLine, "id" | "section"> & { text: string };

type StoredLine = Pick<OpeningLine, "section"> & {
  words: readonly { language: string; text: string }[];
};

/** Every section, empty ones too, in the language the company wrote it in. */
export function toOwnSections({
  language,
  lines,
}: {
  language: string | null;
  lines: readonly StoredLine[];
}): Record<OpeningSection, string[]> {
  const read = (section: OpeningSection) =>
    lines.flatMap((line) =>
      line.section === section
        ? line.words.flatMap((word) => (word.language === language ? [word.text] : []))
        : [],
    );

  return {
    about: read("about"),
    asks: read("asks"),
    company: read("company"),
    does: read("does"),
    offers: read("offers"),
    plus: read("plus"),
    steps: read("steps"),
  };
}

/** The posting's lines in the words the company wrote them in, in its order, then what it took out. */
async function readOwnLines(
  client: TransactionClient,
  { language, openingId }: { language: string | null; openingId: string },
): Promise<OwnLine[]> {
  const lines = await client.query.openingLines.findMany({
    orderBy: (row) => [asc(row.section), asc(row.position)],
    where: { openingId },
    with: { words: true },
  });

  return lines.flatMap(({ id, section, words }) => {
    const own = words.find((word) => word.language === language);
    return own ? [{ id, section, text: own.text }] : [];
  });
}

/**
 * Makes `sections` say these lines. One that's still there keeps its translations and what teaches it;
 * a changed one is a new line, since neither is about its words anymore. `keepsRemoved` holds on to
 * what's gone, so an undo brings it back whole.
 */
export async function writeOwnLines(
  tx: TransactionClient,
  {
    keepsRemoved = false,
    language,
    lines,
    openingId,
    sections = OPENING_SECTIONS,
  }: {
    keepsRemoved?: boolean;
    language: string;
    lines: readonly { section: OpeningSection; text: string }[];
    openingId: string;
    sections?: readonly OpeningSection[];
  },
): Promise<void> {
  const stored = await readOwnLines(tx, { language, openingId });
  const unused = new Map(stored.map((line) => [line.id, line]));

  const placed = sections.flatMap((section) =>
    lines
      .filter((line) => line.section === section)
      .map(({ text }, position) => {
        const same = [...unused.values()].find(
          (line) => line.section === section && line.text === text,
        );

        unused.delete(same?.id ?? "");
        return { id: same?.id ?? null, position, section, text };
      }),
  );

  const kept = placed.flatMap(({ id, position }) => (id ? [{ id, position }] : []));

  const removed = matching.openingLines({
    id: { notIn: kept.map(({ id }) => id) },
    openingId,
    section: { in: [...sections] },
  });

  await (keepsRemoved
    ? tx.update(tables.openingLines).set({ position: null }).where(removed)
    : tx.delete(tables.openingLines).where(removed));

  if (kept.length > 0) {
    // Two lines never share a place, not even while they trade it.
    await tx
      .update(tables.openingLines)
      .set({ position: sql`-1 - ${tables.openingLines.position}` })
      .where(matching.openingLines({ id: { in: kept.map(({ id }) => id) } }));

    await tx.execute(sql`
      UPDATE opening_lines line SET position = placed.position
      FROM unnest(
        ${sql.param(kept.map(({ id }) => id))}::uuid[],
        ${sql.param(kept.map(({ position }) => position))}::smallint[]
      ) placed (id, position)
      WHERE line.id = placed.id
    `);
  }

  const added = placed.filter(({ id }) => id === null);

  if (added.length === 0) {
    return;
  }

  const rows = await tx
    .insert(tables.openingLines)
    .values(added.map(({ position, section }) => ({ openingId, position, section })))
    .returning();

  await tx.insert(tables.openingLineWords).values(
    rows.flatMap(({ id, position, section }) => {
      const line = added.find((one) => one.section === section && one.position === position);
      return line ? [{ language, lineId: id, text: line.text }] : [];
    }),
  );
}

/**
 * Saves what a model made of some lines, on those that are still there: one changed meanwhile is a
 * new line, which the next run does.
 */
export async function saveOnLines<Value>({
  lines,
  organizationId,
  save,
}: {
  lines: readonly { id: string; made: readonly Value[] }[];
  organizationId: string;
  save: (tx: TransactionClient, values: { lineId: string; value: Value }[]) => Promise<unknown>;
}): Promise<void> {
  await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const kept = await tx.query.openingLines.findMany({
      columns: { id: true },
      where: { id: { in: lines.map(({ id }) => id) } },
    });

    const ids = new Set(kept.map(({ id }) => id));

    await save(
      tx,
      lines
        .filter(({ id }) => ids.has(id))
        .flatMap(({ id, made }) => made.map((value) => ({ lineId: id, value }))),
    );
  });
}
