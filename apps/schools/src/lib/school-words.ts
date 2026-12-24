import "server-only";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { getWords } from "@zoonk/core/schools/places/place-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";

/** What this school's country calls things, in the reader's language. */
export async function getSchoolWords(place: string) {
  return getWords({ language: await getAppLocale(), place: findPlace({ code: place }) });
}
