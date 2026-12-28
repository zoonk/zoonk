/** Plurals and accents aside, so "bactérias" in the text finds "bactéria" on the drawing. */
export function plainWord(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/(?<=\p{L}{3})(?:es|s)(?=\s|$)/gu, "");
}

export function boldWords(text: string): string[] {
  return [...text.matchAll(/\*\*(?<word>[^*]+)\*\*/gu)].map(({ groups }) => groups?.word ?? "");
}
