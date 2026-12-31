import { toStableId } from "../../_utils/stable-id";

/** A school can give the course before the library has written it. */
export function schoolLanguageId(
  language: string,
  targetLanguage: string,
  stage: "youngTeens" | null = "youngTeens",
): string {
  return toStableId(stage ?? "language", language, targetLanguage);
}
