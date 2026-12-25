import { readFile } from "node:fs/promises";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { TARGET_LOCALES } from "../translations/catalogs.ts";
import { type Catalog, type NativePlatform } from "../translations/groups.ts";
import { androidCatalogNames, androidEnglishPath } from "./android-catalogs.ts";
import { readAndroidEnglish } from "./android-codec.ts";
import { appleCatalogNames, appleEnglishPath } from "./apple-catalogs.ts";
import createXcstringsCodec from "./apple-codec.ts";
import { placeholderKinds } from "./placeholder-kinds.ts";

/** One Apple table or Android resource file: its English, written where the app's developers write it. */
export type NativeCatalog = Catalog & { packageName: NativePlatform; content: string };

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

async function readAppleCatalog(catalog: string) {
  const content = await readFile(appleEnglishPath(catalog), "utf8");
  const messages = createXcstringsCodec().decodeAll(content)[DEFAULT_LOCALE] ?? [];
  return toCatalog({ content, messages, name: catalog, packageName: "apple" });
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
    apple: () => appleCatalogNames().map((catalog) => readAppleCatalog(catalog)),
  };

  return Promise.all(platforms.flatMap((platform) => readers[platform]()));
}
