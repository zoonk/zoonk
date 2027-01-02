/** What a publisher shortens, and how people say it. */
export type Shortened = readonly (readonly [short: RegExp, said: string])[];

/** Spells a name's shortened words out, shouting them when the rest of it shouts. */
export function spellOut(name: string, shortened: Shortened): string {
  const shouts = name === name.toUpperCase();

  return shortened
    .reduce(
      (said, [short, long]) => said.replaceAll(short, shouts ? long.toUpperCase() : long),
      name,
    )
    .replaceAll(/\s+/gu, " ")
    .trim();
}
