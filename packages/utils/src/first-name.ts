/** How people address somebody before their name, without its dot. */
const TITLES: ReadonlySet<string> = new Set(
  [
    "dona dom seu senhor senhora sr sra srta doutor doutora don doña señor señora señorita",
    "doctor doctora mr mrs ms miss mx sir dr dra prof professor professora",
    "herr frau monsieur madame mme mlle signor signora sig dott pan pani",
  ].flatMap((some) => some.split(" ")),
);

function isTitle(word: string): boolean {
  return TITLES.has(word.toLowerCase().replace(/\.$/u, ""));
}

/** "Célia Ramos" is Célia, and "Dona Célia" is never just "Dona". */
export function getFirstName(name: string): string {
  const words = name.trim().split(/\s+/u);
  const first = words.findIndex((word) => !isTitle(word));
  return first === -1 ? name : words.slice(0, first + 1).join(" ");
}
