#!/usr/bin/env node
import { parseArgs } from "node:util";
import { getString, isJsonObject } from "../../../../packages/utils/src/json.ts";
import { resolveApiOrigin } from "../api-origin.ts";
import { type LoginPlace, credentialsPath } from "../credentials.ts";
import { CliError, EXIT_CODES, describeParseError, usageError } from "../errors.ts";
import {
  type ApiRequest,
  BAD_REQUEST,
  type HttpResult,
  UNAUTHORIZED,
  unexpectedResponse,
} from "../http.ts";
import { logIn, logOut } from "../login.ts";
import { COMPANY } from "../program.ts";
import { notLoggedIn, sendAuthorized } from "../session.ts";
import { buildRequest } from "./build-request.ts";
import { GROUPS, type Group, findCommand, toFlag } from "./commands.ts";
import { COMPANY_HELP, GROUP_HELP, describeCommand } from "./help.ts";
import { VERSION, update } from "./update.ts";
import { UPLOAD_HELP, readPictures, uploadPictures } from "./upload.ts";

const COMPANIES_PATH = "/v1/companies";

function wrongUsage(message: string): CliError {
  return usageError(message, COMPANY.command);
}

/** Every flag any command takes; a command refuses the ones that aren't its own. */
const FLAGS = Object.fromEntries(
  GROUPS.flatMap(({ commands }) => commands.flatMap(({ options }) => options)).map(
    ({ name, type }) => [
      toFlag(name),
      { type: type === "boolean" ? ("boolean" as const) : ("string" as const) },
    ],
  ),
);

/** `--answered=false` asks for the unanswered ones, which `parseArgs` alone can't say. */
function splitAnswers(argv: string[]) {
  const off = argv.flatMap((arg) => /^--(?<flag>[a-z-]+)=false$/u.exec(arg)?.groups?.flag ?? []);

  return {
    argv: argv
      .filter((arg) => !/^--[a-z-]+=false$/u.test(arg))
      .map((arg) => arg.replace(/^(?<flag>--[a-z-]+)=true$/u, "$<flag>")),
    off: Object.fromEntries(off.map((flag) => [flag, false])),
  };
}

function parseCommandLine(sent: string[]) {
  const { argv, off } = splitAnswers(sent);

  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      args: argv,
      options: {
        ...FLAGS,
        api: { type: "string" },
        brand: { type: "string" },
        help: { short: "h", type: "boolean" },
        still: { type: "string" },
        team: { type: "string" },
        version: { short: "v", type: "boolean" },
      },
    });

    const { api, brand, help, still, team, version, ...given } = values;

    return {
      api: typeof api === "string" ? api : undefined,
      asked: {
        brand: typeof brand === "string" ? brand : undefined,
        team: typeof team === "string" ? team : undefined,
      },
      given: { ...given, ...off } as Record<string, boolean | string | undefined>,
      help: help === true,
      still: typeof still === "string" ? still : undefined,
      version: version === true,
      words: positionals,
    };
  } catch (error) {
    throw wrongUsage(describeParseError(error));
  }
}

function toError(place: LoginPlace, result: HttpResult): CliError {
  if (result.status === UNAUTHORIZED) {
    return notLoggedIn(place);
  }

  const error = isJsonObject(result.body) ? result.body.error : null;
  const message = getString(error, "message");

  return message
    ? new CliError(message, result.status === BAD_REQUEST ? EXIT_CODES.usage : EXIT_CODES.failed)
    : unexpectedResponse(result);
}

async function send(place: LoginPlace, request: ApiRequest): Promise<Record<string, unknown>> {
  const result = await sendAuthorized({ ...place, request });

  if (!result.ok) {
    throw toError(place, result);
  }

  if (!isJsonObject(result.body)) {
    throw unexpectedResponse(result);
  }

  return result.body;
}

type Listed = { id: string; name: string };

async function listCompanies(place: LoginPlace, group: Group): Promise<unknown[]> {
  const { companies } = await send(place, {
    method: "GET",
    path: `${COMPANIES_PATH}?product=${group.product}`,
  });

  const listed: unknown[] = Array.isArray(companies) ? companies : [];

  return listed.filter(
    // An API from before Teams names no product, and has pages alone.
    (company) => (getString(company, "product") ?? "brands") === group.product,
  );
}

function toListed(company: unknown): Listed[] {
  const name = getString(company, "slug");
  return name ? [{ id: getString(company, "id") ?? name, name }] : [];
}

/** With one company there's nothing to ask; with several, guessing could suggest things to the wrong one. */
async function pickCompany(
  place: LoginPlace,
  { asked, group }: { asked: string | undefined; group: Group },
): Promise<string> {
  const named = asked ?? process.env[group.env];

  // A page's name is its own in the API. A company in Teams can have the same one, so its id goes.
  if (named && group.name === "brand") {
    return named;
  }

  const companies = await listCompanies(place, group);
  const listed = companies.flatMap((company) => toListed(company));
  const names = listed.map(({ name }) => name).join(", ");

  if (named) {
    const found = listed.find(({ id, name }) => name === named.toLowerCase() || id === named);

    if (!found) {
      throw new CliError(
        names ? `You're not in "${named}". Yours: ${names}.` : `You're not in "${named}".`,
      );
    }

    return found.id;
  }

  const [only] = listed;

  if (!only) {
    throw new CliError(`You're not in any company yet. ${group.start}`);
  }

  if (listed.length > 1) {
    throw wrongUsage(`Which company? Add --${group.name} with one of: ${names}.`);
  }

  return group.name === "brand" ? only.name : only.id;
}

function printJson(body: unknown) {
  process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
}

type Line = ReturnType<typeof parseCommandLine> & { group: Group };

async function runUpload(place: LoginPlace, { asked, group, help, still, words }: Line) {
  if (help) {
    process.stdout.write(UPLOAD_HELP);
    return;
  }

  const files = readPictures({ files: words.slice(1), still });
  const company = encodeURIComponent(await pickCompany(place, { asked: asked.brand, group }));

  const post = (path: string, body: Record<string, unknown>) =>
    send(place, { body, method: "POST", path: `${COMPANIES_PATH}/${company}${path}` });

  printJson(await uploadPictures({ files, post }));
}

async function runGroup(place: LoginPlace, line: Line) {
  const { asked, given, group, help, words } = line;

  if (words[0] === "list" && !help) {
    printJson({ companies: await listCompanies(place, group) });
    return;
  }

  if (group.name === "brand" && words[0] === "upload") {
    await runUpload(place, line);
    return;
  }

  const found = findCommand(group, words);
  const other = GROUPS.find(({ name }) => name !== group.name && asked[name] !== undefined);

  if (!found) {
    throw wrongUsage(`Unknown command "${group.name} ${words.join(" ")}".`);
  }

  if (help) {
    process.stdout.write(describeCommand({ command: found.command, group }));
    return;
  }

  if (other) {
    throw wrongUsage(`"zoonk ${group.name}" has no --${other.name} option.`);
  }

  const { path, ...request } = buildRequest({
    args: found.rest,
    command: found.command,
    given,
    group,
  });

  const company = encodeURIComponent(await pickCompany(place, { asked: asked[group.name], group }));
  const body = await send(place, { ...request, path: `${COMPANIES_PATH}/${company}${path}` });
  printJson(body);
  const approveAt = getString(body, "approveAt");

  if (approveAt && (body.published === false || body.done === false)) {
    process.stderr.write(
      group.name === "brand"
        ? `Nothing changed yet. An admin approves it at ${approveAt}\n`
        : `Nothing changed yet. A person approves it at ${approveAt}\n`,
    );
  }
}

async function run(argv: string[]) {
  const line = parseCommandLine(argv);
  const [first, ...rest] = line.words;
  const group = GROUPS.find(({ name }) => name === first);

  if (line.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  if (first === undefined || first === "help" || (line.help && !group)) {
    process.stdout.write(COMPANY_HELP);
    return;
  }

  const place = {
    file: credentialsPath(process.env, COMPANY),
    origin: resolveApiOrigin(line.api ?? process.env.ZOONK_API_URL, COMPANY),
    program: COMPANY,
  };

  if (group && rest.length > 0 && rest[0] !== "help") {
    await runGroup(place, { ...line, group, words: rest });
    return;
  }

  if (group) {
    process.stdout.write(GROUP_HELP[group.name]);
    return;
  }

  if (rest.length > 0 || !["login", "logout", "update", "upgrade"].includes(first)) {
    throw wrongUsage(`Unknown command "${line.words.join(" ")}".`);
  }

  if (first === "update" || first === "upgrade") {
    await update();
    return;
  }

  if (first === "logout") {
    await logOut(place);
    return;
  }

  await logIn(place);
  const lists = await Promise.all(GROUPS.map((each) => listCompanies(place, each)));
  printJson({ companies: lists.flat() });
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = error instanceof CliError ? error.exitCode : EXIT_CODES.failed;
}
