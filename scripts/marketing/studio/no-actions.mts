const ACTION = /^export async function (?<name>\w+)/gmu;

/** Puts nothing behind a school's Server Actions: a picture presses no button, and theirs bring the whole database in. */
export default function withoutActions(source: string): string {
  return Array.from(
    source.matchAll(ACTION),
    ([, name = ""]) => `export const ${name} = async () => null;`,
  ).join("\n");
}
