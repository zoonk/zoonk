import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, resolve } from "node:path";
import { publicTextProblem } from "./public-text.mts";
import { withoutHeredocs, withoutQuotedText } from "./shell-text.mts";

export type Shell = { command: string; cwd: string };

const GH_WRITE =
  /\bgh\b[^;&|\n]*?\s(?<kind>(?:pr|issue|discussion)\s+(?:create|new|edit|comment|review|close|reopen)|api)\b/u;

const MAX_DRAFT_BYTES = 1_000_000;

const GH_COMMAND = /\bgh\s+(?:[^'";&|\n]|'[^']*'|"(?:\\.|[^"\\])*")+/gu;
const ARGUMENT = /(?:[^\s'"]|'[^']*'|"(?:\\.|[^"\\])*")+/gu;
const POST_FLAG = /^(?:--body-file|-F|--body|-b|--title|-t|--comment|-c)(?:=|$)/u;
const API_FLAG = /^(?:--field|-F|--raw-field|-f)(?:=|$)/u;

const WRITTEN_HERE =
  "This check runs before the command does, so it can't read a draft the same command writes. Write the draft in one command and post it in the next.";

const UNREADABLE =
  "Can't check the draft. Pass a readable, literal file path from the current directory.";

const ASSIGNMENT =
  /(?:^|[\s;&(])(?<name>[A-Za-z_]\w*)\+?=(?<value>"[^"\n]*"|'[^'\n]*'|[^\s;&|()]*)/gu;

function unquote(text: string): string {
  return text.replaceAll(/["']/gu, "");
}

/**
 * A draft's path with the command's own variables filled in: `S=/tmp/x; … --body-file $S/pr.md`. A
 * variable counts when the command names it once, with a literal value. What's posted straight from
 * a variable (`--body "$BODY"`) is never read this way: its value can come from anywhere.
 */
function expandPath(path: string, command: string): string {
  const assignments = [...withoutHeredocs(command).matchAll(ASSIGNMENT)];
  const known = new Map([["HOME", homedir()]]);

  const expand = (text: string) =>
    text
      .replaceAll(/\$\{?(?<name>\w+)\}?/gu, (match, name: string) => known.get(name) ?? match)
      .replace(/^~(?=\/)/u, homedir());

  for (const { groups } of assignments) {
    const name = groups?.name ?? "";
    const value = expand(unquote(groups?.value ?? ""));
    const once = assignments.filter((other) => other.groups?.name === name).length === 1;

    const setElsewhere = new RegExp(
      String.raw`\b(?:read|for|export|local)\b[^;\n]*\b${name}\b`,
      "u",
    );

    if (once && !/[$\u0060]/u.test(value) && !setElsewhere.test(command)) {
      known.set(name, value);
    }
  }

  return expand(path);
}

const HEREDOC_WRITE =
  /\bcat\s*>\s*(?<target>"[^"\n]+"|'[^'\n]+'|[^\s<]+)\s*<<-?\s*'(?<tag>\w+)'\n(?<body>[^]*?)\n\s*\k<tag>(?=\n|$)/gu;

/** The draft this command writes with `cat > <path> <<'EOF'`, when nothing else in it names the file. */
function heredocBody({ command, path }: { command: string; path: string }): string | null {
  const mentions = withoutHeredocs(command).split(basename(path)).length - 1;

  const [write, another] = [...command.matchAll(HEREDOC_WRITE)].filter(
    ({ groups }) => expandPath(unquote(groups?.target ?? ""), command) === path,
  );

  return write && !another && mentions === 2 ? (write.groups?.body ?? null) : null;
}

const LEADING_CD = /^\s*cd\s+(?<to>"[^"\n]+"|'[^'\n]+'|[^\s;&|()]+)\s*(?:&&|;|\n)/u;

/** Where a relative path starts. Null when the command moves in any way but one leading `cd`. */
function startOf({ command, cwd }: Shell): string | null {
  const code = withoutHeredocs(command);
  const moves = code.match(/(?:^|[\s;&(])(?:cd|pushd|popd)\b/gu) ?? [];
  const to = LEADING_CD.exec(code)?.groups?.to;

  if (moves.length === 0) {
    return cwd;
  }

  const target = expandPath(unquote(to ?? "$"), command);
  return moves.length === 1 && !/[$\u0060]/u.test(target) ? resolve(cwd, target) : null;
}

function fileProblem({ command, cwd, path }: Shell & { path: string }): string | null {
  if (path === "-") {
    const body = /<<-?\s*'(?<tag>\w+)'\n(?<body>[^]*?)\n\s*\k<tag>(?=\n|$)/u.exec(command)?.groups
      ?.body;

    return body === undefined
      ? "Use a draft file or a quoted heredoc so the text can be checked."
      : publicTextProblem(body);
  }

  const written = heredocBody({ command, path });

  if (written !== null) {
    return publicTextProblem(written);
  }

  // A file this command also writes may not hold, once posted, what it holds now.
  if (
    [...command.matchAll(HEREDOC_WRITE)].some(({ groups }) =>
      groups?.target?.includes(basename(path)),
    )
  ) {
    return WRITTEN_HERE;
  }

  const start = isAbsolute(path) ? cwd : startOf({ command, cwd });

  if (start === null) {
    return "Use an absolute draft path when changing directories.";
  }

  try {
    const file = resolve(start, path);
    const info = statSync(file);

    if (!info.isFile() || info.size > MAX_DRAFT_BYTES) {
      return "Use a regular file under 1 MB for the draft so it can be checked before posting.";
    }

    return publicTextProblem(readFileSync(file, "utf8"));
  } catch {
    return withoutHeredocs(command).split(basename(path)).length > 2 ? WRITTEN_HERE : UNREADABLE;
  }
}

type DraftArgument = Shell & { api: boolean; flag: string; raw: string };

function argumentProblem({ command, cwd, flag, raw: typed, api }: DraftArgument): string | null {
  const isFile = !api && (flag === "--body-file" || flag === "-F");
  const raw = isFile ? expandPath(typed, command) : typed;

  const value = raw.replaceAll(
    /'(?<single>[^']*)'|"(?<double>(?:\\.|[^"\\])*)"/gu,
    "$<single>$<double>",
  );

  const content = api ? /^(?:title|body)=(?<text>[^]*)$/u.exec(value)?.groups?.text : value;

  if (content === undefined) {
    return null;
  }

  if (/\$[({a-z_]|\u0060/iu.test(raw.replaceAll(/'[^']*'/gu, ""))) {
    return "Put the final text in a draft file or a literal argument so it can be checked.";
  }

  if (api && (flag === "-F" || flag === "--field") && content.startsWith("@")) {
    return fileProblem({ command, cwd, path: content.slice(1) });
  }

  return isFile ? fileProblem({ command, cwd, path: content }) : publicTextProblem(content);
}

function postProblem({ command, cwd, post }: Shell & { post: string }): string | null {
  const kind = GH_WRITE.exec(withoutQuotedText(post))?.groups?.kind;

  if (!kind) {
    return null;
  }

  const api = kind === "api";
  const args = post.match(ARGUMENT) ?? [];

  for (const [index, arg] of args.entries()) {
    if ((api ? API_FLAG : POST_FLAG).test(arg)) {
      const [flag = ""] = arg.split("=");
      const raw = arg.includes("=") ? arg.slice(flag.length + 1) : (args[index + 1] ?? "");
      const problem = argumentProblem({ api, command, cwd, flag, raw });

      if (problem) {
        return problem;
      }
    }
  }

  return null;
}

/** What a command would post to GitHub that can't go public, or can't be checked. */
export function draftProblem({ command, cwd }: Shell): string | null {
  const joined = command.replaceAll("\\\n", " ");

  if (GH_WRITE.test(withoutQuotedText(joined))) {
    for (const [post] of joined.matchAll(GH_COMMAND)) {
      const problem = postProblem({ command: joined, cwd, post });

      if (problem) {
        return problem;
      }
    }
  }

  return null;
}
