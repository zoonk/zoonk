import brandCommands from "../brand-commands.json" with { type: "json" };
import teamCommands from "../team-commands.json" with { type: "json" };

export type CompanyOption = {
  about?: string;
  choices?: string[];
  fallback?: boolean | number | string;
  name: string;
  type: string;
};

export type CompanyCommand = {
  arguments: string[];
  command: string;
  description: string;
  /** Its request comes from a JSON file. */
  file: boolean;
  method: string;
  options: CompanyOption[];
  path: string;
  summary: string;
};

/** The commands of one of our products, after its name: `zoonk brand` or `zoonk team`. */
export type Group = {
  /** Made from the API's own list (`pnpm openapi:generate`), so the two never differ. */
  commands: CompanyCommand[];
  /** Says which company, in place of `--brand` or `--team`. */
  env: "ZOONK_BRAND" | "ZOONK_TEAM";
  /** For whoever isn't in one yet. */
  start: string;
  name: "brand" | "team";
  /** What the API calls the companies of this group. */
  product: "brands" | "teams";
};

export const BRAND: Group = {
  commands: brandCommands,
  env: "ZOONK_BRAND",
  name: "brand",
  product: "brands",
  start: "Make a page at https://brands.zoonk.com",
};

export const TEAM: Group = {
  commands: teamCommands,
  env: "ZOONK_TEAM",
  name: "team",
  product: "teams",
  start: "Open one at https://teams.zoonk.com",
};

export const GROUPS = [BRAND, TEAM] as const;

/** `requestKey` is `--request-key`. */
export function toFlag(name: string): string {
  return name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}

/** The longest name wins: `changes status` over `changes`. */
export function findCommand(
  { commands }: Group,
  words: readonly string[],
): { command: CompanyCommand; rest: string[] } | null {
  const [found] = commands
    .map((command) => ({ command, length: command.command.split(" ").length }))
    .filter(({ command, length }) => words.slice(0, length).join(" ") === command.command)
    .toSorted((left, right) => right.length - left.length);

  return found ? { command: found.command, rest: words.slice(found.length) } : null;
}
