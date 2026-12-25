import { letter, luggage, note, plants, polite } from "./written-cases";
import { borrowedBooks, busTickets, lockerCodes, taxiFare } from "./written-programs";

/**
 * Practices as their writer sends them, before code turns them into the activity that's stored:
 * the templates whose turns need more than the tool's own fields.
 */

export const writtenPracticeFixtures = {
  borrowedBooks,
  busTickets,
  letter,
  lockerCodes,
  luggage,
  note,
  plants,
  polite,
  taxiFare,
};

/** The language each one is written in. */
export const writtenPracticeLanguages: Record<keyof typeof writtenPracticeFixtures, string> = {
  borrowedBooks: "en",
  busTickets: "en",
  letter: "en",
  lockerCodes: "en",
  luggage: "pt",
  note: "es",
  plants: "en",
  polite: "fr",
  taxiFare: "en",
};
