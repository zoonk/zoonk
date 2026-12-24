import { type Place, findPlace } from "@zoonk/core/schools/places/find-place";
import { getWords } from "@zoonk/core/schools/places/place-words";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** The day every picture is taken on: a Thursday in the middle of a school year. */
export const TODAY = "2027-03-11";

/** Made up, and from several countries. */
export const CLASS = [
  "Ava Brooks",
  "Ben Carter",
  "Camila Reyes",
  "Daniel Kim",
  "Ella Novak",
  "Farah Aziz",
  "Gabriel Souza",
  "Hana Sato",
  "Isaac Bloom",
  "Jada Miles",
  "Kofi Mensah",
  "Layla Haddad",
  "Mateo Cruz",
  "Nina Petrov",
  "Omar Khan",
  "Priya Nair",
  "Quinn Hale",
  "Rosa Duarte",
  "Sam Webb",
  "Theo Martin",
  "Uma Verma",
  "Victor Cole",
  "Wren West",
  "Yusuf Demir",
] as const;

export const TEACHER = "Grace Lin";
export const PRINCIPAL = "Dana Cole";
export const CLASS_NAME = "6A";

/** An id the app's screens only hold on to. */
export function toId(number: number): string {
  return `00000000-0000-7000-8000-${String(number).padStart(12, "0")}`;
}

export const CLASS_ID = toId(6);

export function toShownName(full: string) {
  const [short = full, last = ""] = full.split(" ");
  return { full, initials: `${short.charAt(0)}${last.charAt(0)}`, kept: short, short };
}

/** The countries whose rules are written, for the languages read there. Every other one gets the usual rules. */
const PLACES: Partial<Record<string, string>> = { en: "US", pt: "BR" };

/** The rules and the words of the reader's own country, as a school there gets them on its first day. */
export function useSchoolPlace(): {
  language: string;
  name: (name: Record<string, string>) => string;
  place: Place;
  words: ReturnType<typeof getWords>;
} {
  const language = useAppLocale();
  const place = findPlace({ code: PLACES[language] ?? "default" });

  return {
    language,
    name: (name) => readName({ language, languages: [language], name }),
    place,
    words: getWords({ language, place }),
  };
}
