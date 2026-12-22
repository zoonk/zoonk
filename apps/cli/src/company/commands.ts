import commands from "../brand-commands.json" with { type: "json" };

export type BrandOption = {
  about?: string;
  choices?: string[];
  fallback?: boolean | number | string;
  name: string;
  type: string;
};

export type BrandCommand = {
  arguments: string[];
  command: string;
  description: string;
  /** Its request comes from a JSON file. */
  file: boolean;
  method: string;
  options: BrandOption[];
  path: string;
  summary: string;
};

/** Made from the API's own list (`pnpm openapi:generate`), so the two never differ. */
export const BRAND_COMMANDS: BrandCommand[] = commands;

/** `requestKey` is `--request-key`. */
export function toFlag(name: string): string {
  return name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}

/** The longest name wins: `changes status` over `changes`. */
export function findBrandCommand(
  words: readonly string[],
): { command: BrandCommand; rest: string[] } | null {
  const [found] = BRAND_COMMANDS.map((command) => ({
    command,
    length: command.command.split(" ").length,
  }))
    .filter(({ command, length }) => words.slice(0, length).join(" ") === command.command)
    .toSorted((left, right) => right.length - left.length);

  return found ? { command: found.command, rest: words.slice(found.length) } : null;
}
