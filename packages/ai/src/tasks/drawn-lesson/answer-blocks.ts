import { z } from "zod";

/** The last block of a language in an answer, or null when there's none. */
export function readBlock(text: string, language: "json" | "tsx"): string | null {
  const blocks = [...text.matchAll(/```(?<name>\w*)[^\n]*\n(?<body>[\s\S]*?)\n?```/gu)];
  return blocks.findLast(({ groups }) => groups?.name === language)?.groups?.body ?? null;
}

/** An answer's JSON, in a block or bare. Null when it isn't JSON, which a repair or the next step handles. */
export function readJson(text: string): unknown {
  const bare = text.slice(
    text.search(/[[{]/u),
    Math.max(text.lastIndexOf("}"), text.lastIndexOf("]")) + 1,
  );

  try {
    return JSON.parse(readBlock(text, "json") ?? bare);
    // oxlint-disable-next-line zoonk/no-silent-catch -- An answer that isn't JSON changes nothing, and its caller goes on with what it had.
  } catch {
    return null;
  }
}

const programChangeSchema = z.object({ find: z.string().min(1), replace: z.string() });
const wordsChangeSchema = z.object({ path: z.string().min(1), value: z.unknown() });

export type ProgramChange = z.infer<typeof programChangeSchema>;
export type WordsChange = z.infer<typeof wordsChangeSchema>;

function listOf(answer: unknown): unknown[] {
  if (Array.isArray(answer)) {
    return answer;
  }

  return answer ? [answer] : [];
}

/** The changes an answer holds, each only when it has its shape. */
export function readProgramChanges(answer: unknown): ProgramChange[] {
  return listOf(answer).flatMap((one) => programChangeSchema.safeParse(one).data ?? []);
}

export function readWordsChanges(answer: unknown): WordsChange[] {
  return listOf(answer).flatMap((one) => wordsChangeSchema.safeParse(one).data ?? []);
}

/** Changes only what's found exactly once, so a line copied wrong leaves the program as it was. */
export function changeProgram(program: string, changes: readonly ProgramChange[]): string {
  return changes.reduce(
    (now, { find, replace }) =>
      now.split(find).length === 2 ? now.replace(find, () => replace) : now,
    program,
  );
}

function isContainer(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** A copy of a lesson with a new value at each path, such as `cases[1].after`, or the field it lacked. */
export function changeWords(lesson: unknown, changes: readonly WordsChange[]): unknown {
  const changed: unknown = structuredClone(lesson);

  for (const { path, value } of changes) {
    const keys = path
      .replaceAll(/\[(?<index>\d+)\]/gu, ".$<index>")
      .split(".")
      .filter(Boolean);

    const last = keys.pop();

    const owner = keys.reduce<unknown>(
      (at, key) => (isContainer(at) && Object.hasOwn(at, key) ? at[key] : undefined),
      changed,
    );

    const fits =
      isContainer(owner) &&
      last !== undefined &&
      last !== "__proto__" &&
      (Object.hasOwn(owner, last) || !Array.isArray(owner));

    if (fits) {
      owner[last] = value;
    }
  }

  return changed;
}

export const REPAIR_FORMAT = `Return only one json block, a list of { "find": "text that's in the program exactly once, copied as it is", "replace": "what goes in its place" }.`;

export function toBulletList(lines: readonly string[], most = lines.length): string {
  return lines
    .slice(0, most)
    .map((line) => `- ${line}`)
    .join("\n");
}
