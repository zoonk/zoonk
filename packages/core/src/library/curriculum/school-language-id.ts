import { TTS_SUPPORTED_LANGUAGE_CODES } from "@zoonk/utils/languages";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { toStableId } from "../../_utils/stable-id";

/** A school can give the course before the library has written it. */
export function schoolLanguageId(
  language: string,
  targetLanguage: string,
  stage: "youngTeens" | null = "youngTeens",
): string {
  return toStableId(stage ?? "language", language, targetLanguage);
}

/** What one of these courses teaches, told from its id alone while nobody has written it. */
export function findTargetLanguage(courseId: string): string | null {
  const isIt = (targetLanguage: string) =>
    SUPPORTED_LOCALES.some(
      (language) =>
        schoolLanguageId(language, targetLanguage) === courseId ||
        schoolLanguageId(language, targetLanguage, null) === courseId,
    );

  return TTS_SUPPORTED_LANGUAGE_CODES.find((targetLanguage) => isIt(targetLanguage)) ?? null;
}
