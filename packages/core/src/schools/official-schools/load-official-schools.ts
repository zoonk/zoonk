import "server-only";
import { type Readable } from "node:stream";
import { db, eq, matching, sql, tables } from "@zoonk/db";
import { parse } from "csv-parse";
import { findPlace } from "../places/find-place";
import { type OfficialSchoolLine } from "./official-school";
import { OFFICIAL_LISTS, type OfficialList, type OfficialListName } from "./sources";

const BATCH = 2000;
/** A list that lost this much since the last one is a broken file, not schools closing. */
const FEWEST_KEPT = 0.8;

async function saveLines({
  authority,
  lines,
  startedAt,
}: {
  authority: string;
  lines: OfficialSchoolLine[];
  startedAt: Date;
}): Promise<void> {
  await db.execute(sql`
    INSERT INTO official_schools
      (authority, number, name, search_name, place, town, stages, is_public, email, phone, updated_at)
    SELECT ${authority}, line.number, line.name, line."searchName", line.place, line.town,
      line.stages, line."isPublic", line.email, line.phone, ${startedAt.toISOString()}::timestamp
    FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS line(
      number text, name text, "searchName" text, place text, town text, stages text[],
      "isPublic" boolean, email text, phone text)
    ON CONFLICT (authority, number) DO UPDATE SET name = excluded.name,
      search_name = excluded.search_name, place = excluded.place, town = excluded.town,
      stages = excluded.stages, is_public = excluded.is_public, email = excluded.email,
      phone = excluded.phone, updated_at = excluded.updated_at`);
}

function readRows(list: OfficialList, file: Readable): AsyncIterable<Record<string, string>> {
  return file.pipe(
    parse({
      bom: true,
      columns: true,
      delimiter: list.delimiter,
      encoding: "latin1",
      relax_quotes: true,
    }),
  );
}

async function readStages(list: OfficialList, file: Readable | undefined) {
  const stages = new Map<string, string[]>();

  if (!list.readStages) {
    return stages;
  }

  if (!file) {
    throw new Error(`${list.authority} says what each school teaches in a second file. Pass both.`);
  }

  for await (const row of readRows(list, file)) {
    const said = list.readStages(row);
    stages.set(said.number, said.stages);
  }

  return stages;
}

async function* readLines(list: OfficialList, files: { schools: Readable; stages?: Readable }) {
  const { stages } = findPlace({ code: list.stagesOf });
  const taught = await readStages(list, files.stages);

  for await (const row of readRows(list, files.schools)) {
    const line = list.read(row, stages);

    if (line?.name && line.number) {
      yield { ...line, stages: taught.get(line.number) ?? line.stages };
    }
  }
}

/**
 * Brings one publisher's list, from its own file. Loading it again updates it, and a school that's no
 * longer there leaves the list and never the schools opened from it.
 */
export async function loadOfficialSchools({
  files,
  name,
}: {
  files: { schools: Readable; stages?: Readable };
  name: OfficialListName;
}): Promise<{ loaded: number; removed: number }> {
  const list: OfficialList = OFFICIAL_LISTS[name];
  const { authority } = list;
  // Ours and not the database's, whose own clock may be in another time zone than its columns.
  const startedAt = new Date();

  const known = await db.$count(
    tables.officialSchools,
    eq(tables.officialSchools.authority, authority),
  );

  const waiting = new Map<string, OfficialSchoolLine>();

  let loaded = 0;

  const flush = async () => {
    await saveLines({ authority, lines: [...waiting.values()], startedAt });
    loaded += waiting.size;
    waiting.clear();
  };

  for await (const line of readLines(list, files)) {
    waiting.set(line.number, line);

    if (waiting.size === BATCH) {
      await flush();
    }
  }

  await flush();

  if (loaded < known * FEWEST_KEPT) {
    throw new Error(
      `${authority} had ${known} schools and this file has ${loaded}. Nothing was removed.`,
    );
  }

  const { rowCount } = await db
    .delete(tables.officialSchools)
    .where(matching.officialSchools({ authority, updatedAt: { lt: startedAt } }));

  return { loaded, removed: rowCount ?? 0 };
}
