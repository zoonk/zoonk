import { type PieceName } from "@/lib/pieces";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { DEFAULT_LOCALE, type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";

const OWN_COUNTRY: Partial<Record<SupportedLocale, string>> = { [DEFAULT_LOCALE]: "US", pt: "BR" };

/**
 * The country a page is mostly read in, from its language and never from who is reading. Null for a language
 * whose countries have no file here.
 */
async function getOwnPlace() {
  const locale = await getAppLocale();

  const code = OWN_COUNTRY[locale];
  return code ? findPlace({ code }) : null;
}

/** A code of the reader's own curriculum, where it's one we have. */
export async function getCodePiece(): Promise<PieceName> {
  const place = await getOwnPlace();
  return place?.code === "BR" ? "codeBr" : "codeUs";
}

/** Where cards to hold up aren't offered, the pages show a paper check instead. */
export async function showsCards(): Promise<boolean> {
  const place = await getOwnPlace();
  return place?.answerCards !== false;
}

/** The official exams students sit there, such as “SAT or ACT”. Null where we have none. */
export async function nameOfficialExams(): Promise<string | null> {
  const [locale, place] = await Promise.all([getAppLocale(), getOwnPlace()]);

  return (
    place &&
    new Intl.ListFormat(getFormattingLocale(locale), { type: "disjunction" }).format(
      place.exams.map(({ name }) => name),
    )
  );
}
