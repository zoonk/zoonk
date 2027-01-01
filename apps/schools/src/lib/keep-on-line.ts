const MOST_ON_A_LINE = 12;

/** A short name isn't cut in a title: "ESL 3", and never "ESL" over "3". */
export function keepOnLine(name: string): string {
  return name.length <= MOST_ON_A_LINE ? name.replaceAll(" ", "\u00A0") : name;
}
