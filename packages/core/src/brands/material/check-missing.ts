import { type CodeBlock, type DraftScreen } from "../lesson-drafts/draft-contract";
import { isRunOf, shareOf, toCodeLines } from "./_utils/code-lines";
import { type LeftOutReason, type Material, type MaterialBlock } from "./material-contract";

export type LeftOut = { block: number; reason: LeftOutReason };

/** So much of it stays in the later one that it's the same file, further on. */
const REPLACED = 0.5;
/** A file comes back within this many blocks. Looking through a whole manual's takes minutes. */
const MOST_LATER = 60;

const COMMENT = /^\s*(?:#|\/\/|::)/u;
/** What a file says about itself, `// … the rest stays` included. Nobody types it for it to run. */
const NOTE = /^\s*(?:#|\/\/|\/\*|\*|\{\/\*|<!--)/u;
const MOVES = /^\s*cd\b/u;
const SAVES_WORK = /^\s*git (?:add|branch|checkout|commit|diff|log|stash|status|switch)\b/u;

const listCommands = (code: string) =>
  toCodeLines(code)
    .filter((line) => !COMMENT.test(line))
    .map((line) => line.trim());

type Shown = { commands: ReadonlySet<string>; files: string[]; lines: ReadonlySet<string> };

function listShown(screens: readonly DraftScreen[]): Shown {
  const blocks = screens.flatMap((screen): CodeBlock[] =>
    screen.type === "code" ? screen.blocks : [],
  );

  const files = blocks.flatMap((block) => {
    if (block.type === "file") {
      return block.code;
    }

    return block.type === "terminal" ? block.output : [];
  });

  return {
    commands: new Set(
      blocks.flatMap((block) => (block.type === "terminal" ? listCommands(block.commands) : [])),
    ),
    files,
    lines: new Set(files.flatMap((file) => toCodeLines(file))),
  };
}

function isShown({ code, kind }: MaterialBlock, { commands, files, lines }: Shown): boolean {
  if (kind === "commands") {
    return listCommands(code).every((line) => commands.has(line) || MOVES.test(line));
  }

  // In parts over several screens, all of it is still there.
  return (
    files.some((file) => isRunOf(code, file)) ||
    toCodeLines(code).every((line) => lines.has(line) || NOTE.test(line))
  );
}

function isReplaced(block: MaterialBlock, later: readonly MaterialBlock[]): boolean {
  return later.some(
    ({ code, kind, name }) =>
      kind === "file" &&
      (name === block.name || block.name === "") &&
      shareOf(block.code, code) >= REPLACED,
  );
}

function findOwnReason(
  block: MaterialBlock,
  later: readonly MaterialBlock[],
): LeftOutReason | null {
  if (block.isOptional) {
    return "optional";
  }

  if (block.kind === "commands") {
    return listCommands(block.code).every((line) => SAVES_WORK.test(line))
      ? "versionControl"
      : null;
  }

  return isReplaced(block, later) ? "earlier" : null;
}

/**
 * What a lesson leaves out of its material, each with its reason: a command, or a file. `unsaid` is
 * one nobody gave a reason for, which may leave someone stuck.
 */
export function listLeftOut({
  material: { blocks },
  said = [],
  screens,
}: {
  material: Pick<Material, "blocks">;
  /** The reasons whoever wrote the lesson gave. */
  said?: readonly LeftOut[];
  screens: readonly DraftScreen[];
}): LeftOut[] {
  const shown = listShown(screens);
  const reasons = new Map(said.map(({ block, reason }) => [block, reason]));

  return blocks.flatMap((block, index) => {
    const isNeeded = block.kind === "commands" || block.kind === "file";

    if (!isNeeded || isShown(block, shown)) {
      return [];
    }

    const reason =
      findOwnReason(block, blocks.slice(index + 1, index + 1 + MOST_LATER)) ??
      reasons.get(block.number) ??
      (block.kind === "file" && !block.name ? "aside" : "unsaid");

    return [{ block: block.number, reason }];
  });
}
