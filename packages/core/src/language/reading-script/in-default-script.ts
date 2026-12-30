import "server-only";
import { inReaderScript } from "./_utils/in-reader-script";
import { getReaderScript } from "./_utils/reader-script";

/**
 * Text of `language` as someone who hasn't chosen a script reads it, for a page everyone shares.
 */
export function inDefaultScript<T>(value: T, language: string | null): T {
  return inReaderScript(value, { language, script: getReaderScript({ language, scripts: {} }) });
}
