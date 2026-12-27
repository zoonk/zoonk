import "server-only";
import { type Readable } from "node:stream";
import { parse } from "csv-parse";
import { findPlace } from "../places/find-place";
import { type OfficialSchoolLine } from "./official-school";
import { OFFICIAL_LISTS, type OfficialList, type OfficialListName } from "./sources";

export type OfficialListFiles = { schools: Readable; stages?: Readable };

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

/** Every open school of a publisher's own file, with only what we keep of it. */
export async function* readOfficialList({
  files,
  name,
}: {
  files: OfficialListFiles;
  name: OfficialListName;
}): AsyncGenerator<OfficialSchoolLine> {
  const list: OfficialList = OFFICIAL_LISTS[name];
  const { stages } = findPlace({ code: list.stagesOf });
  const taught = await readStages(list, files.stages);

  for await (const row of readRows(list, files.schools)) {
    const line = list.read(row, stages);

    if (line?.number && /\p{L}/u.test(line.name)) {
      yield { ...line, stages: taught.get(line.number) ?? line.stages };
    }
  }
}
