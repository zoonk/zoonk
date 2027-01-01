import { findLanguage } from "@zoonk/core/library/activities/programs/program-languages";
import { type CodeFence } from "@zoonk/utils/code-fence";
import { type CommandLine, readCommandLines } from "@zoonk/utils/command-lines";

const SCRIPT =
  /^#!|^\s*(?:case|for|function|if|select|until|while)\b|^\s*[\w-]+\s*\(\)\s*(?:\{|$)/mu;

/** What someone types in a terminal, line by line. Null for a program, a shell's own included. */
export function readCommands({
  code,
  language,
  title,
}: Pick<CodeFence, "code" | "language" | "title">): CommandLine[] | null {
  return !title && findLanguage(language)?.name === "Bash" && !SCRIPT.test(code)
    ? readCommandLines(code)
    : null;
}
