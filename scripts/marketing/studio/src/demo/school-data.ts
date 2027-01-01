import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { type Place, findPlace } from "@zoonk/core/schools/places/find-place";
import { getWords } from "@zoonk/core/schools/places/place-words";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { SCHOOLS, type SchoolId } from "./school-frame";

/** The day every picture is taken on: a Thursday in the middle of a school year. */
export const TODAY = "2027-03-11";

/** A list of people that was read with nothing to ask about it. */
export const NO_DOUBTS: SeenImport["doubts"] = {
  classes: [],
  emails: null,
  grades: [],
  language: false,
  noClass: 0,
  pair: null,
  rows: [],
  samePerson: [],
  sharedName: null,
  teaches: [],
};

/** Who's in the pictures. Everyone is made up. */
type Cast = {
  /** Whoever a student asks to talk to. */
  helper: { full: string; initials: string; short: string };
  /** Whose two children go to different schools. */
  parent: string;
  principal: string;
  school: SchoolId;
  /** Where the other child goes. */
  siblingSchool: SchoolId;
  /** Whose report it is. */
  reported: string;
  students: readonly string[];
  teacher: string;
};

const WORLD: Cast = {
  helper: { full: "Ines Duarte", initials: "ID", short: "Ines" },
  parent: "Aisha Khan",
  principal: "Dana Cole",
  reported: "Diego",
  school: "riverbend",
  siblingSchool: "maple",
  students: [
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
  ],
  teacher: "Grace Lin",
};

const BRAZIL: Cast = {
  helper: { full: "Inês Duarte", initials: "ID", short: "Inês" },
  parent: "Regina Siqueira",
  principal: "Cláudia Peçanha",
  reported: "Mateus",
  school: "aguas",
  siblingSchool: "cedro",
  students: [
    "Ana Prado",
    "Bento Farias",
    "Caio Nogueira",
    "Davi Teles",
    "Elisa Monteiro",
    "Flora Assis",
    "Gael Pimentel",
    "Helena Vaz",
    "Ísis Rocha",
    "João Sampaio",
    "Kauã Meireles",
    "Lara Peixoto",
    "Miguel Teixeira",
    "Nina Falcão",
    "Otávio Siqueira",
    "Pietra Moura",
    "Rafaela Couto",
    "Ravi Guimarães",
    "Sofia Bittencourt",
    "Theo Macedo",
    "Valentina Queiroz",
    "Vicente Amaral",
    "Yasmin Leal",
    "Zeca Portela",
  ],
  teacher: "Marina Alves",
};

/** By their place in the class, so each picture tells the same story in every language. */
export const AWAY = 1;
export const TOLD_AWAY = 17;
export const LATE = 14;
const SIBLING = "Sara";

export function getCast(language: string) {
  const cast = language === "pt" ? BRAZIL : WORLD;
  const nameOf = (index: number) => toShownName(cast.students[index] ?? "").short;

  return {
    ...cast,
    away: nameOf(AWAY),
    children: [nameOf(LATE), SIBLING] as const,
    look: { ...SCHOOLS[cast.school], crestUrl: null },
    schoolName: SCHOOLS[cast.school].name,
    student: cast.students[0] ?? "",
  };
}

export function useCast() {
  return getCast(useAppLocale());
}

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
export function useSchoolPlace(code?: string): {
  language: string;
  name: (name: Record<string, string>) => string;
  place: Place;
  words: ReturnType<typeof getWords>;
} {
  const language = useAppLocale();
  const place = findPlace({ code: code ?? PLACES[language] ?? "default" });

  return {
    language,
    name: (name) => readName({ language, languages: [language], name }),
    place,
    words: getWords({ language, place }),
  };
}
