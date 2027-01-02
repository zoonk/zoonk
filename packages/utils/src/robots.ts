import { SUPPORTED_LOCALES } from "./locale";

/** For robots.txt: each language's address written out, since some crawlers don't read `/*`. */
export function inEveryLanguage(path: string): string[] {
  return [path, ...SUPPORTED_LOCALES.map((locale) => `/${locale}${path}`)];
}
