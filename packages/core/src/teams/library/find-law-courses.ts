import "server-only";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { searchByWords } from "@zoonk/utils/word-search";
import { decideReach } from "../../requirements/applies-to";
import { isAskedOf, listNearSubjects } from "../../requirements/company-laws";
import { hasLessons, lawCards } from "../../requirements/requirements";
import { type CountsTeam } from "../access/count-team";
import { type Reads } from "../access/open-door";
import { type WayHere, getWayHere } from "../required/_utils/way-taught";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { findOurTrainings } from "../required/our-trainings";
import { isTheirOwn, listLawSubjects } from "./law-words";

export type LawCourse = {
  cardId: string;
  /** A law orders this company to give it, as far as it told us. */
  isOrdered: boolean;
  /** Null where we have no course to give. */
  lessons: number | null;
  taught: WayHere;
  title: string;
  /** Null until it's on the company's list. */
  trainingId: string | null;
};

function toLocale(language: string | undefined): SupportedLocale {
  return language && isValidLocale(language) ? language : DEFAULT_LOCALE;
}

/**
 * What the laws where the company is ask for and these words are about, the surest first and those with a course of
 * ours before the rest. What the company said it does never hides one: whoever types "hygiene" wants to hear of it. No
 * model reads the words.
 */
export async function findLawCourses(
  db: CountsTeam & Reads<"teamsCompanies" | "teamsTrainings">,
  {
    isSure = false,
    mayAdd,
    words,
  }: {
    /**
     * For a page that opens the first one by itself, so it has a course. Without it, whoever types picks, and a name's
     * own word is enough.
     */
    isSure?: boolean;
    /** Whoever may not put one on the company's list only hears of those that are there. */
    mayAdd: boolean;
    words: string;
  },
): Promise<LawCourse[]> {
  if (isSure && isTheirOwn(words)) {
    return [];
  }

  const company = await readPlacedCompany(db);
  const facts = toRequirementFacts(company);
  const language = toLocale(company.languages[0]);

  const here = lawCards
    .filter((card) => decideReach(card, { place: facts.place }).reaches !== "no")
    .map((card) => ({ card, title: card.name[language] ?? card.name.en }));

  const meant = listLawSubjects(words, { isSure }).flatMap((subject) => {
    const near = listNearSubjects(subject).map((one) =>
      here.filter(({ card }) => card.subject === one),
    );

    return near.find((some) => some.length > 0) ?? [];
  });

  const named = isSure
    ? []
    : searchByWords(here, {
        search: words,
        toText: ({ card, title }) => `${title} ${card.name.en}`,
      });

  const found = [...new Set([...meant, ...named])];

  if (found.length === 0) {
    return [];
  }

  const cardIds = found.map(({ card }) => card.id);

  const [ours, trainings] = await Promise.all([
    findOurTrainings(undefined, cardIds),
    db.query.teamsTrainings.findMany({
      columns: { cardId: true, id: true, title: true },
      where: { cardId: { in: cardIds }, state: { ne: "retired" } },
    }),
  ]);

  const laws = found.flatMap(({ card, title }) => {
    const training = trainings.find(({ cardId }) => cardId === card.id);
    const taught = getWayHere(card, { facts, ours });

    return training || mayAdd
      ? [
          {
            cardId: card.id,
            isOrdered: isAskedOf(card, facts),
            lessons: taught === "here" && hasLessons(card) ? card.lessons.length : null,
            taught,
            title: training?.title ?? title,
            trainingId: training?.id ?? null,
          },
        ]
      : [];
  });

  const withCourse = laws.filter(({ taught }) => taught === "here");
  return isSure ? withCourse : [...withCourse, ...laws.filter(({ taught }) => taught !== "here")];
}
