import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";

type CompiledString = { key: string; table: string };

type CatalogEntry = { comment?: string; extractionState?: string };

type Catalog = { strings: Record<string, CatalogEntry> };

type StringsData = {
  file: string;
  source: string;
  tables: Record<string, { key: string; comment: string }[]>;
};

type CatalogChange = {
  file: string;
  catalog: Catalog;
  added: CompiledString[];
  removed: CompiledString[];
  updated: CompiledString[];
};

const appleDirectory = path.resolve(import.meta.dirname, "..");

const SHARED_FOLDER = "ZoonkShared";

/** Whose catalogs hold the words more than one app shows. Another app's entry for one of them is a copy. */
const OWNER = "Zoonk";

const {
  values: { app, write },
} = parseArgs({
  options: {
    app: { default: "Zoonk", type: "string" },
    write: { default: false, type: "boolean" },
  },
});

const sourceFolders = [app, SHARED_FOLDER];

const inputStamps = `DerivedData/*/Build/Intermediates.noindex/Zoonk.build/Debug-*/${app}.build/Objects-normal/*/zoonk-strings-inputs.sha256`;

// The format specifiers the compiler writes for interpolations, and escaped percent signs.
const FORMAT_SPECIFIER = /%%|%(?:\d+\$)?(?:@|hh[du]|h[du]|ll[du]|l[duf]|[duf])/gu;

/** Text written without a table, such as `"%@ · %@"`, needs no catalog when it has no words. */
function needsCatalog({ key, table }: CompiledString): boolean {
  return table !== "Localizable" || /\p{L}/u.test(key.replaceAll(FORMAT_SPECIFIER, ""));
}

function readCatalog(file: string): Catalog {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Xcode and Eloqnt write these files.
  return JSON.parse(readFileSync(file, "utf8")) as Catalog;
}

function catalogFiles(owner = app): Map<string, string> {
  const files = globSync(`${owner}/**/*.xcstrings`, { cwd: appleDirectory });

  return new Map(
    files.map((file) => [path.basename(file, ".xcstrings"), path.join(appleDirectory, file)]),
  );
}

const MAPPED_APPLE_PREFIXES = ["/^src/", "/^apple/"];

/**
 * Compilation caching with prefix mapping (or a cross-worktree cache hit) can record a canonical
 * prefix or another worktree's path in `.stringsdata`. Map it back into this checkout so string
 * freshness checks work identically with shared CAS hits.
 */
function normalizeStringsSource(source: string): string {
  const appleRoot = realpathSync(appleDirectory);

  for (const prefix of MAPPED_APPLE_PREFIXES) {
    if (source.startsWith(prefix)) {
      const candidate = path.join(appleRoot, source.slice(prefix.length));
      return existsSync(candidate) ? realpathSync(candidate) : candidate;
    }
  }

  if (existsSync(source)) {
    const resolved = realpathSync(source);

    if (resolved.startsWith(`${appleRoot}${path.sep}`)) {
      return resolved;
    }
  }

  const marker = `${path.sep}apps${path.sep}apple${path.sep}`;
  const markerIndex = source.lastIndexOf(marker);

  if (markerIndex !== -1) {
    const candidate = path.join(appleRoot, source.slice(markerIndex + marker.length));

    if (existsSync(candidate)) {
      return realpathSync(candidate);
    }
  }

  return existsSync(source) ? realpathSync(source) : source;
}

function readStringsData(file: string): StringsData {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The Swift compiler writes this file.
  const data = JSON.parse(readFileSync(file, "utf8")) as Omit<StringsData, "file">;
  return { ...data, file, source: normalizeStringsSource(data.source) };
}

/** Each app source file's newest build, with the strings the app looks up exactly. */
function newestStringsData(): StringsData[] {
  const sources = new Set(
    sourceFolders
      .flatMap((folder) => globSync(`${folder}/**/*.swift`, { cwd: appleDirectory }))
      .map((file) => realpathSync(path.join(appleDirectory, file))),
  );

  const inputs = execFileSync("sh", ["scripts/stamp-string-extraction.sh", "inputs", app], {
    cwd: appleDirectory,
    encoding: "utf8",
  });

  const stamps = globSync(inputStamps, { cwd: appleDirectory })
    .map((file) => path.join(appleDirectory, file))
    .filter((file) => readFileSync(file, "utf8") === inputs)
    .map((file) => ({ directory: path.dirname(file), time: statSync(file).mtimeMs }))
    .toSorted((first, second) => second.time - first.time);

  const bySource = new Map<string, StringsData>();

  for (const { directory } of stamps) {
    for (const file of globSync("*.stringsdata", { cwd: directory })) {
      const data = readStringsData(path.join(directory, file));

      if (sources.has(data.source) && !bySource.has(data.source)) {
        bySource.set(data.source, data);
      }
    }
  }

  if (bySource.size < sources.size) {
    throw new Error(
      `Missing current string extraction for ${sources.size - bySource.size} Swift files. Build the Debug app (` +
        "`make -C apps/apple build`) before checking or syncing catalogs.",
    );
  }

  return [...bySource.values()];
}

function syncedStrings({ data, file }: { data: StringsData[]; file: string }) {
  const directory = mkdtempSync(path.join(tmpdir(), "zoonk-strings-"));
  const copy = path.join(directory, path.basename(file));

  try {
    copyFileSync(file, copy);

    execFileSync(
      "xcrun",
      [
        "xcstringstool",
        "sync",
        copy,
        ...data.flatMap((entry) => ["--stringsdata", entry.file]),
        "--skip-marking-strings-stale",
      ],
      { stdio: "pipe" },
    );

    return readCatalog(copy).strings;
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

/** The owner's catalog for a table another app shows shared words from, and an empty one to start that app's with. */
function ownerCatalog(table: string): Catalog | null {
  const file = app === OWNER ? undefined : catalogFiles(OWNER).get(table);
  return file ? readCatalog(file) : null;
}

/** Makes the catalogs an app needs for the shared words it shows. */
function createCatalogs(compiled: StringsData[]): void {
  const existing = catalogFiles();

  for (const table of new Set(compiled.flatMap(({ tables }) => Object.keys(tables)))) {
    const owned = existing.has(table) ? null : ownerCatalog(table);

    if (owned) {
      const file = path.join(appleDirectory, app, "Resources/Localization", `${table}.xcstrings`);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify({ ...owned, strings: {} }, null, 2)}\n`);
    }
  }
}

function syncCatalog({
  compiled,
  file,
  table,
}: {
  compiled: StringsData[];
  file: string;
  table: string;
}): CatalogChange {
  const catalog = readCatalog(file);
  const owned = ownerCatalog(table)?.strings ?? {};
  const entries = new Map(Object.entries(catalog.strings));
  const data = compiled.filter(({ tables }) => Object.hasOwn(tables, table));
  const strings = data.flatMap(({ tables }) => tables[table] ?? []);
  const currentKeys = new Set(strings.map(({ key }) => key));
  const commentedKeys = new Set(strings.filter(({ comment }) => comment).map(({ key }) => key));
  const added = [...currentKeys].filter((key) => !entries.has(key));

  const removed = [...entries]
    .filter(([key, entry]) => !currentKeys.has(key) && entry.extractionState !== "manual")
    .map(([key]) => key);

  const updated: string[] = [];
  const synced = data.length > 0 ? syncedStrings({ data, file }) : {};

  for (const [key, extracted] of Object.entries(synced).filter(([catalogKey]) =>
    currentKeys.has(catalogKey),
  )) {
    const copied = owned[key];
    const entry = copied ?? extracted;

    if (!copied && !commentedKeys.has(key) && entry.extractionState !== "manual") {
      delete entry.comment;
    }

    const original = entries.get(key);

    if (!isDeepStrictEqual(original, entry)) {
      entries.set(key, entry);

      if (original) {
        updated.push(key);
      }
    }
  }

  for (const key of removed) {
    entries.delete(key);
  }

  return {
    added: added.map((key) => ({ key, table })),
    catalog: { ...catalog, strings: Object.fromEntries(entries) },
    file,
    removed: removed.map((key) => ({ key, table })),
    updated: updated.map((key) => ({ key, table })),
  };
}

function syncCatalogs(): void {
  const compiled = newestStringsData();

  if (write) {
    createCatalogs(compiled);
  }

  const catalogs = catalogFiles();
  const changes = [...catalogs].map(([table, file]) => syncCatalog({ compiled, file, table }));

  const unresolved = compiled.flatMap(({ tables }) =>
    Object.entries(tables)
      .filter(([table]) => !catalogs.has(table))
      .flatMap(([table, strings]) =>
        strings.map(({ key }) => ({ key, table })).filter((string) => needsCatalog(string)),
      ),
  );

  const added = changes.flatMap((change) => change.added);
  const removed = changes.flatMap((change) => change.removed);
  const updated = changes.flatMap((change) => change.updated);

  if (unresolved.length > 0) {
    process.stderr.write(
      `No String Catalog for:\n${listStrings(unresolved)}` +
        "Give each string the `table:` of its feature's catalog.\n",
    );

    process.exitCode = 1;
    return;
  }

  if (added.length + removed.length + updated.length === 0) {
    process.stdout.write("String Catalogs match the built app.\n");
    return;
  }

  const report =
    (added.length > 0 ? `Missing from their String Catalogs:\n${listStrings(added)}` : "") +
    (removed.length > 0 ? `Unused String Catalog entries:\n${listStrings(removed)}` : "") +
    (updated.length > 0 ? `Outdated String Catalog entries:\n${listStrings(updated)}` : "");

  if (!write) {
    process.stderr.write(
      `${report}Run \`pnpm --filter apple i18n:sync\` to sync, then translate any new strings.\n`,
    );

    process.exitCode = 1;
    return;
  }

  for (const change of changes) {
    if (change.added.length + change.removed.length + change.updated.length > 0) {
      const { catalog, file } = change;
      const source = readFileSync(file, "utf8");

      const json = JSON.stringify(catalog, null, 2).replaceAll(
        /^(?<key>\s*"(?:[^"\\]|\\.)*"): /gmu,
        "$<key> : ",
      );

      writeFileSync(file, source.endsWith("\n") ? `${json}\n` : json);
    }
  }

  process.stdout.write(
    `Synced String Catalogs (${added.length} added, ${removed.length} removed, ${updated.length} updated).\n`,
  );
}

function listStrings(strings: CompiledString[]): string {
  const lines = strings.map((string) => `  ${string.table}: ${JSON.stringify(string.key)}\n`);
  return [...new Set(lines)].join("");
}

if (import.meta.main) {
  syncCatalogs();
}
