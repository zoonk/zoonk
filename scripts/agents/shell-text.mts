/** How `git` starts, whatever options come before its subcommand. */
export const GIT = String.raw`\bgit(?:\s+(?:-[Cc]\s+\S+|--no-pager|--[\w-]+=\S+))*\s+`;

export function withoutHeredocs(command: string): string {
  return command.replaceAll(/<<-?\s*['"]?(?<tag>\w+)['"]?\n[^]*?\n\s*\k<tag>(?=\n|$)/gu, "");
}

/**
 * Quoted strings and heredoc bodies are data, such as a commit message that names a flag. A quoted
 * plain word is code: the shell runs `"git"` as `git`.
 */
export function withoutQuotedText(command: string): string {
  return withoutHeredocs(command).replaceAll(/'[^']*'|"(?:\\.|[^"\\])*"/gu, (quoted) => {
    const text = quoted.slice(1, -1);
    return /^[^'"\\\s;&|]+$/u.test(text) ? text : '""';
  });
}
