import { foundRow } from "@zoonk/db";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import "server-only";
import { searchByWords } from "@zoonk/utils/word-search";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { isLawIn, listNearSubjects, readLawName } from "../../requirements/laws-here";
import { hasLessons, lawCards } from "../../requirements/requirements";
import { type Reads } from "../access/open-door";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { type WayHere, getWayHere } from "../required/_utils/way-taught";
import { toPlace, toReader } from "../required/law-reader";
import { findOurTrainings } from "../required/our-trainings";
import { isTheirOwn, listLawSubjects } from "./law-words";

export type LawCourse = {
  cardId: string;
  /** Null where we have no course to give. */
  lessons: number | null;
  picture: LessonIcon | null;
  taught: WayHere;
  title: string;
  /** Null until it's on the company's list. */
  trainingId: string | null;
};

function toLocale(language: string | undefined): SupportedLocale {
  return language && isValidLocale(language) ? language : DEFAULT_LOCALE;
}

/**
 * The laws where the company is that these words are about, the surest first and those with a course of ours before the
 * rest. No model reads the words.
 */
export async function findLawCourses(
  db: Reads<"teamsCompanies" | "teamsTrainings">,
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

  const company = foundRow(await db.query.teamsCompanies.findFirst());
  const place = toPlace(company);
  const language = toLocale(company.languages[0]);

  const here = lawCards
    .filter((card) => isLawIn(card, place))
    .map((card) => {
      const name = readLawName(card, place);
      return { card, title: name[language] ?? name.en };
    });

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
      columns: { ...PICTURED_TRAINING, id: true, lawPlace: true, lawSchedule: true, title: true },
      where: { cardId: { in: cardIds }, state: { ne: "retired" } },
    }),
  ]);

  const trainingOf = (cardId: string) =>
    trainings.find((training) => training.cardId === cardId) ?? null;

  const pictureOf = await readPictures(
    found.map(({ card }) => trainingOf(card.id) ?? { cardId: card.id, iconId: null }),
  );

  const laws = found.flatMap(({ card, title }) => {
    const training = trainingOf(card.id);
    const taught = getWayHere(card, { ours, reader: toReader(company, { card, training }) });

    return training || mayAdd
      ? [
          {
            cardId: card.id,
            lessons: taught === "here" && hasLessons(card) ? card.lessons.length : null,
            picture: pictureOf(training ?? { cardId: card.id, iconId: null }),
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
