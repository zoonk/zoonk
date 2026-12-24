/** Languages written from right to left, by their base tag. */
const RIGHT_TO_LEFT = new Set(["ar", "arc", "ckb", "dv", "fa", "he", "ps", "sd", "ug", "ur", "yi"]);

/** For words in a language of their own inside a page in another one. */
export function getTextDirection(language: string): "ltr" | "rtl" {
  return RIGHT_TO_LEFT.has(language.split("-", 1)[0]?.toLowerCase() ?? "") ? "rtl" : "ltr";
}
