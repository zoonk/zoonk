import { type World, fact, note, readLogs, save } from "./base.mts";

/** Every request both apps answered since the test version was deployed (or the last `minutes`), read for errors, slow ones and things a log shouldn't have. */
export async function rowlogs(world: World, { minutes }: Record<string, string> = {}) {
  for (const target of [world.teams, world.api]) {
    const rows = await readLogs(target, minutes ? Date.now() - Number(minutes) * 60_000 : target.dep.createdAt);
    save(`all-${target.app}.json`, JSON.stringify(rows));
    const said = rows.flatMap((row) => (row.logs ?? []).map((line: any) => ({ at: row.timestamp, level: line.level, path: row.requestPath, status: row.statusCode, words: String(line.message) })));
    for (const line of said) note(target.app.toUpperCase(), line.level, line.status, line.path, line.words.slice(0, 1200));
    const all = said.map(({ words }) => words).join("\n"), asked = rows.map(({ requestPath }) => String(requestPath)).join("\n");
    const names = /Paula|Noah|Nunes|Reyes|Victor|Diane|Foster|Pawprint|Hollybrook|Zulmira|Quental|left knee|Lia Torres|Ruth Adler/gu, address = /[\w.+-]+@[\w-]+\.[a-z]{2,}/giu, secrets = /postgres(?:ql)?:\/\/|bearer\s+\w{10,}|session_token=|eyJ[\w-]{20,}|sk_(?:test|live)_/giu;
    fact("logs", `READ\t${target.app}: ${rows.length} requests, ${said.length} lines, ${said.filter(({ level }) => /error|fatal/u.test(level)).length} errors, ${said.filter(({ level }) => /warn/u.test(level)).length} warnings, ${rows.filter(({ statusCode }) => statusCode >= 500).length} answered 5xx; names ${all.match(names)?.length ?? 0}, addresses ${all.match(address)?.length ?? 0}, secrets ${all.match(secrets)?.length ?? 0}; refused queries ${all.match(/failed query/giu)?.length ?? 0}; in the addresses people asked for: names ${asked.match(names)?.length ?? 0}, email addresses ${decodeURIComponent(asked.replaceAll(/%(?![\da-f]{2})/giu, "")).match(address)?.length ?? 0}`);
  }
}
