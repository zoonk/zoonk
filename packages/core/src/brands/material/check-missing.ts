import { type CodeBlock, type DraftScreen } from "../lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "../lessons/page-lesson-limits";
import { isRunOf, shareOf, toCodeLines } from "./_utils/code-lines";
import { type Material, type MaterialBlock } from "./material-contract";

/** Why something the material has isn't on a screen, which whoever reads the draft can check. */
export const LEFT_OUT_REASONS = [
  "aside",
  "earlier",
  "optional",
  "otherWay",
  "versionControl",
] as const;

export type LeftOutReason = (typeof LEFT_OUT_REASONS)[number];
export type LeftOut = { block: number; reason: LeftOutReason };

/** So much of it stays in the later one that it's the same file, further on. */
const REPLACED = 0.5;

const COMMENT = /^\s*(?:#|\/\/|::)/u;
const SAVES_WORK = /^\s*git (?:add|branch|checkout|commit|diff|log|stash|status|switch)\b/u;

const listCommands = (code: string) =>
  toCodeLines(code)
    .filter((line) => !COMMENT.test(line))
    .map((line) => line.trim());

type Shown = { commands: ReadonlySet<string>; files: string[] };

function listShown(screens: readonly DraftScreen[]): Shown {
  const blocks = screens.flatMap((screen): CodeBlock[] =>
    screen.type === "code" ? screen.blocks : [],
  );

  return {
    commands: new Set(
      blocks.flatMap((block) => (block.type === "terminal" ? listCommands(block.commands) : [])),
    ),
    files: blocks.flatMap((block) => (block.type === "file" ? block.code : [])),
  };
}

function isShown({ code, kind }: MaterialBlock, { commands, files }: Shown): boolean {
  if (kind === "commands") {
    return listCommands(code).every((line) => commands.has(line));
  }

  if (files.some((file) => isRunOf(code, file))) {
    return true;
  }

  // Longer than a screen holds, it's shown in parts.
  const lines = toCodeLines(code);
  const shown = new Set(files.flatMap((file) => toCodeLines(file)));
  return lines.length > PAGE_LESSON_LIMITS.codeLines && lines.every((line) => shown.has(line));
}

function isReplaced(block: MaterialBlock, blocks: readonly MaterialBlock[]): boolean {
  return blocks.some(
    ({ code, kind, name, number }) =>
      kind === "file" &&
      number > block.number &&
      (name === block.name || block.name === "") &&
      shareOf(block.code, code) >= REPLACED,
  );
}

function findOwnReason(
  block: MaterialBlock,
  blocks: readonly MaterialBlock[],
): LeftOutReason | null {
  if (block.isOptional) {
    return "optional";
  }

  if (block.kind === "commands") {
    return listCommands(block.code).every((line) => SAVES_WORK.test(line))
      ? "versionControl"
      : null;
  }

  return isReplaced(block, blocks) ? "earlier" : null;
}

/**
 * What a lesson leaves out of its material, each with its reason, and what nobody gave one for: a
 * command, or a named file as the page leaves it. Someone would be stuck without those.
 */
export function findMissing({
  material: { blocks },
  said = [],
  screens,
}: {
  material: Pick<Material, "blocks">;
  /** The reasons whoever wrote the lesson gave. */
  said?: readonly LeftOut[];
  screens: readonly DraftScreen[];
}): { leftOut: LeftOut[]; missing: MaterialBlock[] } {
  const shown = listShown(screens);
  const reasons = new Map(said.map(({ block, reason }) => [block, reason]));
  const leftOut: LeftOut[] = [];
  const missing: MaterialBlock[] = [];

  for (const block of blocks) {
    const isNeeded = block.kind === "commands" || block.kind === "file";

    if (isNeeded && !isShown(block, shown)) {
      const reason =
        findOwnReason(block, blocks) ??
        reasons.get(block.number) ??
        (block.kind === "file" && !block.name ? "aside" : null);

      if (reason) {
        leftOut.push({ block: block.number, reason });
      } else {
        missing.push(block);
      }
    }
  }

  return { leftOut, missing };
}
