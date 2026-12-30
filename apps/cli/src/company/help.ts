import { BRAND_COMMANDS, type BrandCommand, type BrandOption, toFlag } from "./commands.ts";

const NAME_WIDTH = 34;

export function describeUsage({ arguments: named, command, file, options }: BrandCommand): string {
  return [
    `zoonk brand ${command}`,
    ...named.map((name) => `<${name}>`),
    file && "<file.json>",
    options.length > 0 && "[options]",
  ]
    .filter(Boolean)
    .join(" ");
}

function describeOption({ about, choices, fallback, name, type }: BrandOption): string {
  const value = type === "boolean" ? "[=false]" : ` <${type === "integer" ? "n" : "text"}>`;

  const details = [
    about,
    choices && `One of ${choices.join(", ")}`,
    fallback !== undefined && fallback !== false && `Default ${String(fallback)}`,
  ].filter(Boolean);

  return `  ${`--${toFlag(name)}${value}`.padEnd(NAME_WIDTH)}${details.join(". ")}`.trimEnd();
}

export function describeCommand(command: BrandCommand): string {
  return [
    `Usage: ${describeUsage(command)}`,
    "",
    command.description,
    "",
    ...command.options.map((option) => describeOption(option)),
    `  ${"--brand <name>".padEnd(NAME_WIDTH)}Which company, when you're in several`,
    "",
  ].join("\n");
}

function listCommand(command: BrandCommand): string {
  const usage = describeUsage(command).replace("zoonk ", "").replace(" [options]", "");
  return `  ${usage.padEnd(NAME_WIDTH)}${command.summary}`;
}

export const COMPANY_HELP = `Usage: zoonk <command>

  login                             Log in through your browser
  logout                            End this computer's login
  update                            Install the latest version, as upgrade does
  --version                         The version you have
  brand list                        Your companies

What your company has on Zoonk, and suggestions for it:

${BRAND_COMMANDS.map((command) => listCommand(command)).join("\n")}
  brand upload <picture...>         Send pictures of your product, for a lesson

  zoonk brand <command> --help      What one command takes

In several companies, say which: --brand <name>, or ZOONK_BRAND. The name is the one in its
address, so acme for acme.zoonk.app.

Suggestions change nothing until an admin approves them with a passkey, at the link you get back.
A file of - reads the request from standard input. Answers are JSON on stdout; messages and errors
go to stderr.

Guide: https://brands.zoonk.com/docs/command-line

Exit codes: 0 done, 1 failed, 2 wrong usage, 3 not logged in.
`;
