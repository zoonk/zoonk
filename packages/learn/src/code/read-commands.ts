import { findLanguage } from "@zoonk/core/library/activities/programs/program-languages";
import { type CodeFence } from "@zoonk/utils/code-fence";

const SCRIPT =
  /^#!|^\s*(?:case|for|function|if|select|until|while)\b|^\s*[\w-]+\s*\(\)\s*(?:\{|$)/mu;

const HEREDOC = /(?<!<)<<-?\s*["']?(?<end>\w+)["']?/u;

export type CommandLine = {
  /** Starts a command, as opposed to going on with the one above or saying what it's for. */
  isStart: boolean;
  text: string;
};

type Open = { heredoc: string | null; quote: string | null };

/** The quote a line leaves open, starting inside `quote` or none. */
function findOpenQuote(line: string, quote: string | null): string | null {
  let open = quote;

  for (let index = 0; index < line.length; index += 1) {
    const character = line.charAt(index);

    if (character === "\\" && open !== "'") {
      index += 1;
    } else if (open === null && (character === '"' || character === "'")) {
      open = character;
    } else if (character === open) {
      open = null;
    }
  }

  return open;
}

function readOpen(line: string, { heredoc, quote }: Open): Open {
  if (heredoc) {
    return { heredoc: line.trim() === heredoc ? null : heredoc, quote: null };
  }

  const open = findOpenQuote(line, quote);
  return { heredoc: open ? null : (HEREDOC.exec(line)?.groups?.end ?? null), quote: open };
}

function readLines(code: string): CommandLine[] {
  let open: Open = { heredoc: null, quote: null };
  let goesOn = false;

  return code.split("\n").map((text) => {
    const isComment = text.trimStart().startsWith("#");
    const isStart = !goesOn && text.trim() !== "" && !isComment;

    if (goesOn || !isComment) {
      open = readOpen(text, open);
      goesOn = open.heredoc !== null || open.quote !== null || text.endsWith("\\");
    }

    return { isStart, text };
  });
}

/** What someone types in a terminal, line by line. Null for a program, a shell's own included. */
export function readCommands({
  code,
  language,
  title,
}: Pick<CodeFence, "code" | "language" | "title">): CommandLine[] | null {
  return !title && findLanguage(language)?.name === "Bash" && !SCRIPT.test(code)
    ? readLines(code)
    : null;
}
