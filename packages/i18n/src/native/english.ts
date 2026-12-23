import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { TARGET_LOCALES } from "../translations/catalogs.ts";
import { type Catalog, type NativePlatform } from "../translations/groups.ts";
import { androidCatalogNames, androidEnglishPath } from "./android-catalogs.ts";
import { readAndroidEnglish } from "./android-codec.ts";
import createXcstringsCodec from "./apple-codec.ts";
import { placeholderKinds } from "./placeholder-kinds.ts";

/** One Apple table or Android resource file: its English, written where the app's developers write it. */
export type NativeCatalog = Catalog & { packageName: NativePlatform; content: string };

const APPLE_CATALOGS = fileURLToPath(
  new URL("../../../../apps/apple/Zoonk/Resources/Localization/", import.meta.url),
);

function toCatalog({
  content,
  messages,
  name,
  packageName,
}: {
  content: string;
  messages: { id: string; message: string; description: string[]; printf?: unknown }[];
  name: string;
  packageName: NativePlatform;
}): NativeCatalog {
  return {
    content,
    locales: TARGET_LOCALES,
    messages: messages.map((message) => ({
      comment: message.description.join("\n").trim(),
      english: message.message,
      id: message.id,
      kinds: placeholderKinds(message.printf),
      translations: {},
    })),
    name,
    packageName,
  };
}

async function readAppleCatalog(file: string) {
  const content = await readFile(resolve(APPLE_CATALOGS, file), "utf8");
  const messages = createXcstringsCodec().decodeAll(content)[DEFAULT_LOCALE] ?? [];
  return toCatalog({ content, messages, name: basename(file), packageName: "apple" });
}

async function readAndroidCatalog(catalog: string) {
  const content = await readFile(androidEnglishPath({ catalog }), "utf8");

  return toCatalog({
    content,
    messages: readAndroidEnglish(content),
    name: catalog,
    packageName: "android",
  });
}

export function readNativeEnglish(platforms: readonly NativePlatform[] = ["apple", "android"]) {
  const readers = {
    android: () => androidCatalogNames().map((catalog) => readAndroidCatalog(catalog)),
    apple: () =>
      globSync("*.xcstrings", { cwd: APPLE_CATALOGS })
        .toSorted()
        .map((file) => readAppleCatalog(file)),
  };

  return Promise.all(platforms.flatMap((platform) => readers[platform]()));
}
