import { getBaseLanguage } from "@zoonk/utils/languages";

export function isMandarin(language: string): boolean {
  const base = getBaseLanguage(language);
  return base === "zh" || base === "cmn";
}
