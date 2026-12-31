/** "ICH" for "ich" tells nobody how it sounds; a mark or a stressed syllable does ("rént"). */
export function tellingRespelling({
  respelling,
  word,
}: {
  respelling: string | null | undefined;
  word: string;
}): string | null {
  return respelling && respelling.trim().toLowerCase() !== word.trim().toLowerCase()
    ? respelling
    : null;
}
