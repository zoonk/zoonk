import { firstCharacter } from "./first-character";

/** "Ana Souza" is "AS"; a person with no name is "?". */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/u).filter(Boolean);

  const letters = [words.at(0), words.length > 1 ? words.at(-1) : undefined]
    .map((word) => firstCharacter(word ?? ""))
    .join("");

  return letters.toUpperCase() || "?";
}
