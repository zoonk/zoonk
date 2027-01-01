import {
  BRAND,
  type CompanyCommand,
  type CompanyOption,
  type Group,
  TEAM,
  toFlag,
} from "./commands.ts";

const NAME_WIDTH = 34;

type Asked = { command: CompanyCommand; group: Group };

export function describeUsage({ command: asked, group }: Asked): string {
  const { arguments: named, command, options, request } = asked;

  return [
    `zoonk ${group.name} ${command}`,
    ...named.map((name) => `<${name}>`),
    request && "<file.json>",
    options.length > 0 && "[options]",
  ]
    .filter(Boolean)
    .join(" ");
}

function describeOption({ about, choices, fallback, name, type }: CompanyOption): string {
  const value = type === "boolean" ? "[=false]" : ` <${type === "integer" ? "n" : "text"}>`;

  const details = [
    about,
    choices && `One of ${choices.join(", ")}`,
    fallback !== undefined && fallback !== false && `Default ${String(fallback)}`,
  ].filter(Boolean);

  return `  ${`--${toFlag(name)}${value}`.padEnd(NAME_WIDTH)}${details.join(". ")}`.trimEnd();
}

export function describeCommand({ command, group }: Asked): string {
  return [
    `Usage: ${describeUsage({ command, group })}`,
    "",
    command.description,
    "",
    ...command.options.map((option) => describeOption(option)),
    `  ${`--${group.name} <name>`.padEnd(NAME_WIDTH)}Which company, when you're in several`,
    "",
    ...(command.request
      ? ["The file, where ? is a field you can leave out:", "", command.request, ""]
      : []),
  ].join("\n");
}

function listCommand(asked: Asked): string {
  const usage = describeUsage(asked).replace("zoonk ", "").replace(" [options]", "");
  return `  ${usage.padEnd(NAME_WIDTH)}${asked.command.summary}`;
}

function listCommands(group: Group): string {
  return group.commands.map((command) => listCommand({ command, group })).join("\n");
}

const LOGIN = `Usage: zoonk <command>

  login                             Log in through your browser
  logout                            End this computer's login
  update                            Install the latest version, as upgrade does
  --version                         The version you have`;

const ENDING = `A file of - reads the request from standard input. Answers are JSON on stdout; messages and errors
go to stderr.`;

const EXITS = "Exit codes: 0 done, 1 failed, 2 wrong usage, 3 not logged in.";

const BRAND_HELP = `${LOGIN}
  brand list                        Your companies

What your company has on Zoonk, and suggestions for it:

${listCommands(BRAND)}
  brand upload <picture...>         Send pictures of your product, for a lesson

  zoonk brand <command> --help      What one command takes

In several companies, say which: --brand <name>, or ZOONK_BRAND. The name is the one in its
address, so acme for acme.zoonk.app.

Suggestions change nothing until an admin approves them with a passkey, at the link you get back.
${ENDING}

Guide: https://brands.zoonk.com/docs/command-line

${EXITS}
`;

const TEAM_HELP = `${LOGIN}
  team list                         Your companies

The training of your company's people, and requests for it:

${listCommands(TEAM)}

  zoonk team <command> --help       What one command takes

In several companies, say which: --team <name>, or ZOONK_TEAM. The name is the one in its
address, so acme for teams.zoonk.com/c/acme.

Nobody gets anything until a person approves it with a passkey, at the link you get back.
${ENDING}

Guide: https://teams.zoonk.com/docs/command-line

${EXITS}
`;

export const GROUP_HELP = { brand: BRAND_HELP, team: TEAM_HELP } as const;

export const COMPANY_HELP = `${LOGIN}

  team                              Train your company's people
  brand                             Your company's public page

  zoonk team help                   Every command for training
  zoonk brand help                  Every command for the page

${EXITS}
`;
