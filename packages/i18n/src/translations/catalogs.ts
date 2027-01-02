import { execFile } from "node:child_process";
import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import createPoCodec from "@eloqnt/format-po";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Catalog, PACKAGES, type PackageName, WEB_PACKAGES } from "./groups.ts";

export type Message = {
  id: string;
  message: string;
  description: string[];
  references: { path: string; line?: number }[];
};

/** A translation to write into one catalog. */
export type CatalogWrite = { id: string; locale: string; translation: string };

export type CatalogFile = { path: string; content: string };

export type ReadCatalog = Catalog & {
  packageName: PackageName;
  encode: (writes: CatalogWrite[]) => CatalogFile[];
};

/**
 * Every file is encoded before any is written, and each one lands by a rename, so a codec that
 * refuses one catalog, or a run that stops partway, leaves every file as it was.
 */
export async function writeCatalogFiles(files: CatalogFile[]) {
  await Promise.all(
    files.map(async ({ path, content }) => {
      const temporary = `${path}.${process.pid}.tmp`;
      await writeFile(temporary, content);
      await rename(temporary, path);
    }),
  );
}

const run = promisify(execFile);

const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

const PACKAGE_ROOTS: Record<PackageName, string> = {
  api: "apps/api",
  brands: "apps/brands",
  "company-prices": "packages/company-prices",
  editor: "packages/editor",
  learn: "packages/learn",
  "learner-web": "packages/learner-web",
  main: "apps/main",
  native: "packages/i18n",
  people: "apps/people",
  player: "packages/player",
  schools: "apps/schools",
  sites: "apps/sites",
  teams: "apps/teams",
};

export const TARGET_LOCALES = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

function packageRoot(packageName: PackageName) {
  return resolve(REPO_ROOT, PACKAGE_ROOTS[packageName]);
}

export function packageAt(directory: string) {
  const packageName = PACKAGES.find((name) => packageRoot(name) === resolve(directory));

  if (!packageName) {
    throw new Error(`${directory} isn't a package with translation catalogs.`);
  }

  return packageName;
}

export function catalogPath(packageName: PackageName, locale: string) {
  return resolve(packageRoot(packageName), "messages", `${locale}.po`);
}

function isMissingFile(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

/** Writes each web catalog's English from its code, dropping what the code no longer shows. */
export async function extractWebEnglish() {
  await Promise.all(
    WEB_PACKAGES.map((packageName) =>
      run("pnpm", ["exec", "eloqnt", "extract"], { cwd: packageRoot(packageName) }),
    ),
  );
}

/**
 * Merges translations the way `eloqnt translate` does, so the codec writes what an Eloqnt run would. A translation
 * whose English left the catalog is dropped, as `eloqnt extract` drops it, since the codec refuses to write one.
 */
function withWrites({
  source,
  target,
  writes,
}: {
  source: Message[];
  target: Message[];
  writes: CatalogWrite[];
}): Message[] {
  const existing = new Map(target.map((message) => [message.id, message]));
  const translations = new Map(writes.map((entry) => [entry.id, entry.translation]));

  return source.flatMap((sourceMessage) => {
    const current = existing.get(sourceMessage.id);
    const translation = translations.get(sourceMessage.id);

    if (translation === undefined) {
      return current ? [current] : [];
    }

    return [
      {
        description: current?.description ?? sourceMessage.description,
        id: sourceMessage.id,
        message: translation,
        references: current?.references ?? sourceMessage.references,
      },
    ];
  });
}

async function readCatalog(packageName: PackageName): Promise<ReadCatalog> {
  const codec = createPoCodec();

  /** A locale file nothing has written yet holds no translations. */
  async function decode(locale: string): Promise<Message[]> {
    try {
      const content = await readFile(catalogPath(packageName, locale), "utf8");
      return codec.decode(content, { locale, sourceLocale: DEFAULT_LOCALE });
    } catch (error) {
      if (isMissingFile(error)) {
        return [];
      }

      throw error;
    }
  }

  const source = await decode(DEFAULT_LOCALE);
  const sourceMessagesById = new Map(source.map((message) => [message.id, message]));

  const targets = new Map(
    await Promise.all(
      TARGET_LOCALES.map(async (locale) => [locale as string, await decode(locale)] as const),
    ),
  );

  const translations = new Map(
    [...targets].map(([locale, messages]) => [
      locale,
      new Map(messages.map((message) => [message.id, message.message])),
    ]),
  );

  return {
    encode: (writes) =>
      [...Map.groupBy(writes, (entry) => entry.locale)].map(([locale, entries]) => ({
        content: codec.encode(
          withWrites({ source, target: targets.get(locale) ?? [], writes: entries }),
          { locale, sourceMessagesById },
        ),
        path: catalogPath(packageName, locale),
      })),
    locales: TARGET_LOCALES,
    messages: source.map((message) => ({
      comment: message.description.join("\n").trim(),
      english: message.message,
      id: message.id,
      translations: Object.fromEntries(
        TARGET_LOCALES.map((locale) => [locale, translations.get(locale)?.get(message.id)]),
      ),
    })),
    name: "messages",
    packageName,
  };
}

/** A whole catalog: its English and every language's translations. */
export function catalogFiles({
  messages,
  packageName,
  translations,
}: {
  messages: Message[];
  packageName: PackageName;
  translations: Map<string, Map<string, string>>;
}): CatalogFile[] {
  const codec = createPoCodec();
  const sourceMessagesById = new Map(messages.map((message) => [message.id, message]));

  return [
    {
      content: codec.encode(messages, { locale: DEFAULT_LOCALE, sourceMessagesById }),
      path: catalogPath(packageName, DEFAULT_LOCALE),
    },
    ...[...translations].map(([locale, byId]) => ({
      content: codec.encode(
        messages.flatMap((message) => {
          const translation = byId.get(message.id);
          return translation === undefined ? [] : [{ ...message, message: translation }];
        }),
        { locale, sourceMessagesById },
      ),
      path: catalogPath(packageName, locale),
    })),
  ];
}

/** Reads every package's catalogs. One that doesn't parse throws, so a check never passes without it. */
export async function readCatalogs() {
  return Promise.all(PACKAGES.map((name) => readCatalog(name)));
}
