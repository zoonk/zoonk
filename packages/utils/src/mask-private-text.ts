import { TYPED_WORDS_PARAMS } from "./typed-words-params";

/**
 * `%40` is the "@" of an address inside a URL, and `%2540` of one inside a URL that URL carries. The
 * lookbehind tries each run of characters once, so a long data URL stays cheap.
 */
const EMAIL =
  /(?<![^\s@/?&=#:;,<>()[\]"])[^\s@/?&=#:;,<>()[\]"]+(?:@|%(?:25)*40)[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+/giu;

/** Also inside an address another one carries, such as the page a login goes back to. */
const TYPED_WORDS = new RegExp(
  String.raw`((?:[?&]|%(?:25)*(?:3F|26))(?:${TYPED_WORDS_PARAMS.join("|")})(?:=|%(?:25)*3D))[^&#\s"]+`,
  "giu",
);

export function maskPrivateText(text: string): string {
  return text.replaceAll(TYPED_WORDS, "$1[words]").replaceAll(EMAIL, "[email]");
}
