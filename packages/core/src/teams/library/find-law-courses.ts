import "server-only";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { searchByWords } from "@zoonk/utils/word-search";
import { decideReach } from "../../requirements/applies-to";
import { isAskedOf } from "../../requirements/company-laws";
import { isTaughtHere } from "../../requirements/course-hours";
import { requirements } from "../../requirements/requirements";
import { type CountsTeam } from "../access/count-team";
import { type Reads } from "../access/open-door";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { findOurTrainings } from "../required/our-trainings";
import { isTheirOwn, listLawSubjects } from "./law-words";

export type LawCourse = {
  cardId: string;
  /** A law orders this company to give it, as far as it told us. */
  isOrdered: boolean;
  lessons: number;
  title: string;
  /** Null until it's on the company's list. */
  trainingId: string | null;
};

function toLocale(language: string | undefined): SupportedLocale {
  return language && isValidLocale(language) ? language : DEFAULT_LOCALE;
}

/**
 * The courses on laws of where the company is that these words are about, the surest first. What the company said it
 * does never hides one: whoever types "hygiene" wants to hear of it. No model reads the words.
 */
export async function findLawCourses(
  db: CountsTeam & Reads<"teamsCompanies" | "teamsTrainings">,
  {
    isSure = false,
    mayAdd,
    words,
  }: {
    /** For a page that opens the first one by itself. Without it, whoever types picks, so a name's own word is enough. */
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
  const subjects = listLawSubjects(words, { isSure });

  const here = requirements
    .filter(
      (card) =>
        isTaughtHere(card, facts) && decideReach(card, { place: facts.place }).reaches !== "no",
    )
    .map((card) => ({ card, title: card.name[language] ?? card.name.en }));

  const meant = subjects.flatMap((subject) => here.filter(({ card }) => card.subject === subject));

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

  return found.flatMap(({ card, title }) => {
    const { id: cardId, lessons } = card;
    const training = trainings.find((one) => one.cardId === cardId);

    return training || (mayAdd && ours.has(cardId))
      ? [
          {
            cardId,
            isOrdered: isAskedOf(card, facts),
            lessons: lessons.length,
            title: training?.title ?? title,
            trainingId: training?.id ?? null,
          },
        ]
      : [];
  });
}
