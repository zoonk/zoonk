const HEREDOC = /(?<!<)<<-?\s*["']?(?<end>\w+)["']?/u;
const PROMPT = /^\s*\$ /u;
/** What a shell asks for the rest of a command with. Further in, it sends the output to a file. */
const REST = /^> /u;

export type CommandLine = {
  /** Starts a command, as opposed to going on with the one above or saying what it's for. */
  isStart: boolean;
  text: string;
};

/** What a command still waits for after a line of it. */
type Open = { goesOn: boolean; heredoc: string | null; quote: string | null };

const NOTHING: Open = { goesOn: false, heredoc: null, quote: null };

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

const isComment = (line: string) => line.trimStart().startsWith("#");

function readOpen(line: string, { goesOn, heredoc, quote }: Open): Open {
  if (heredoc) {
    return line.trim() === heredoc ? NOTHING : { goesOn: true, heredoc, quote: null };
  }

  if (!goesOn && isComment(line)) {
    return NOTHING;
  }

  const open = findOpenQuote(line, quote);
  const started = open ? null : (HEREDOC.exec(line)?.groups?.end ?? null);

  return {
    goesOn: open !== null || started !== null || line.endsWith("\\"),
    heredoc: started,
    quote: open,
  };
}

/** What someone types in a terminal, line by line. */
export function readCommandLines(code: string): CommandLine[] {
  let open = NOTHING;

  return code.split("\n").map((text) => {
    const isStart = !open.goesOn && text.trim() !== "" && !isComment(text);
    open = readOpen(text, open);
    return { isStart, text };
  });
}

/** What was typed, without its `$`, and what it printed. */
export type SessionPart = { commands: string; output: string };

/** A terminal as someone copied it, each time it was typed in. Null when no line has a `$`. */
export function readSession(text: string): SessionPart[] | null {
  const lines = text.split(/\r?\n/u);

  if (!lines.some((line) => PROMPT.test(line))) {
    return null;
  }

  const parts: { printed: string[]; typed: string[] }[] = [{ printed: [], typed: [] }];
  let open = NOTHING;

  for (const line of lines) {
    const isStart = PROMPT.test(line);
    const last = parts.at(-1);

    if (isStart || open.goesOn) {
      const typed = open.heredoc && !isStart ? line : line.replace(isStart ? PROMPT : REST, "");
      open = readOpen(typed, isStart ? NOTHING : open);

      if (last?.printed.some((one) => one.trim() !== "")) {
        parts.push({ printed: [], typed: [typed] });
      } else {
        last?.typed.push(typed);
      }
    } else {
      last?.printed.push(line);
    }
  }

  return parts.map(({ printed, typed }) => ({
    commands: typed.join("\n"),
    output: printed
      .join("\n")
      .replace(/^(?:[^\S\n]*\n)+/u, "")
      .trimEnd(),
  }));
}
