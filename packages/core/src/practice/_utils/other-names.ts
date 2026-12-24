import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

type Names = Record<"man" | "woman", readonly [string, string, string]>;

/** Ordinary names for whoever comes next about the same thing, so it's never the same person twice. */
const NAMES: Record<SupportedLocale, Names> = {
  de: {
    man: ["Jonas Vogt", "Martin Seidel", "Peter Lorenz"],
    woman: ["Karin Vogt", "Sabine Lorenz", "Lena Seidel"],
  },
  en: {
    man: ["Ray Whitman", "Paul Desmond", "Chris Navarro"],
    woman: ["Karen Whitman", "Joyce Navarro", "Beth Desmond"],
  },
  es: {
    man: ["Julián Rivas", "Tomás Herrera", "Andrés Solís"],
    woman: ["Beatriz Rivas", "Carmen Solís", "Elena Herrera"],
  },
  fr: {
    man: ["Julien Morel", "Alain Chevalier", "Marc Lacroix"],
    woman: ["Sylvie Morel", "Claire Lacroix", "Hélène Chevalier"],
  },
  it: {
    man: ["Paolo Ferri", "Stefano Galli", "Marco Conti"],
    woman: ["Laura Ferri", "Silvia Conti", "Elena Galli"],
  },
  ja: { man: ["中村健一", "小林直樹", "加藤誠"], woman: ["中村由美", "小林恵子", "加藤麻衣"] },
  ko: { man: ["박준호", "이성민", "최동현"], woman: ["박미영", "이은주", "최지혜"] },
  pl: {
    man: ["Tomasz Zieliński", "Marek Wrona", "Piotr Lis"],
    woman: ["Ewa Zielińska", "Anna Wrona", "Joanna Lis"],
  },
  pt: {
    man: ["Rogério Antunes", "Sérgio Prado", "Fábio Moreira"],
    woman: ["Lúcia Antunes", "Regina Moreira", "Patrícia Prado"],
  },
  tr: {
    man: ["Murat Aydın", "Kemal Şahin", "Emre Koç"],
    woman: ["Ayşe Aydın", "Zeynep Koç", "Selin Şahin"],
  },
};

/** Null the first time, which is the person on the page. */
export function pickOtherName({
  gender,
  language,
  timesBefore,
}: {
  gender: "man" | "woman";
  language: string;
  timesBefore: number;
}): string | null {
  if (timesBefore === 0) {
    return null;
  }

  const names = NAMES[getSupportedLocaleFromLanguage(language)][gender];
  return names[(timesBefore - 1) % names.length] ?? null;
}
