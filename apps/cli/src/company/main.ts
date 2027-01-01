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
import { BRAND_COMMANDS, findBrandCommand, toFlag } from "./commands.ts";
import { COMPANY_HELP, describeCommand } from "./help.ts";
import { VERSION, update } from "./update.ts";
import { UPLOAD_HELP, readPictures, uploadPictures } from "./upload.ts";

const COMPANIES_PATH = "/v1/companies";
const COMPANIES_REQUEST: ApiRequest = { method: "GET", path: COMPANIES_PATH };

function wrongUsage(message: string): CliError {
  return usageError(message, COMPANY.command);
}

/** Every flag any command takes; a command refuses the ones that aren't its own. */
const FLAGS = Object.fromEntries(
  BRAND_COMMANDS.flatMap(({ options }) => options).map(({ name, type }) => [
    toFlag(name),
    { type: type === "boolean" ? ("boolean" as const) : ("string" as const) },
  ]),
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
        version: { short: "v", type: "boolean" },
      },
    });

    const { api, brand, help, still, version, ...given } = values;

    return {
      api: typeof api === "string" ? api : undefined,
      brand: typeof brand === "string" ? brand : undefined,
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

/** With one company there's nothing to ask; with several, guessing could suggest things to the wrong one. */
async function pickBrand(place: LoginPlace, asked: string | undefined): Promise<string> {
  const named = asked ?? process.env.ZOONK_BRAND;

  if (named) {
    return named;
  }

  const { companies } = await send(place, COMPANIES_REQUEST);

  const names = (Array.isArray(companies) ? companies : []).flatMap(
    (company) => getString(company, "slug") ?? [],
  );

  const [only] = names;

  if (!only) {
    throw new CliError("You're not in any company yet. Make a page at https://brands.zoonk.com");
  }

  if (names.length > 1) {
    throw wrongUsage(`Which company? Add --brand with one of: ${names.join(", ")}.`);
  }

  return only;
}

function printJson(body: unknown) {
  process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
}

async function runBrand(
  place: LoginPlace,
  { brand, given, help, still, words }: ReturnType<typeof parseCommandLine>,
) {
  if (words[0] === "list" && !help) {
    printJson(await send(place, COMPANIES_REQUEST));
    return;
  }

  if (words[0] === "upload") {
    if (help) {
      process.stdout.write(UPLOAD_HELP);
      return;
    }

    const files = readPictures({ files: words.slice(1), still });
    const company = encodeURIComponent(await pickBrand(place, brand));

    const post = (path: string, body: Record<string, unknown>) =>
      send(place, { body, method: "POST", path: `${COMPANIES_PATH}/${company}${path}` });

    printJson(await uploadPictures({ files, post }));
    return;
  }

  const found = findBrandCommand(words);

  if (!found) {
    throw wrongUsage(`Unknown command "brand ${words.join(" ")}".`);
  }

  if (help) {
    process.stdout.write(describeCommand(found.command));
    return;
  }

  const { path, ...request } = buildRequest({ args: found.rest, command: found.command, given });
  const company = encodeURIComponent(await pickBrand(place, brand));
  const body = await send(place, { ...request, path: `${COMPANIES_PATH}/${company}${path}` });
  printJson(body);
  const approveAt = getString(body, "approveAt");

  if (body.published === false && approveAt) {
    process.stderr.write(`Nothing changed yet. An admin approves it at ${approveAt}\n`);
  }
}

async function run(argv: string[]) {
  const line = parseCommandLine(argv);
  const [first, ...rest] = line.words;

  if (line.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  if (first === undefined || first === "help" || (line.help && first !== "brand")) {
    process.stdout.write(COMPANY_HELP);
    return;
  }

  const place = {
    file: credentialsPath(process.env, COMPANY),
    origin: resolveApiOrigin(line.api ?? process.env.ZOONK_API_URL, COMPANY),
    program: COMPANY,
  };

  if (first === "brand" && rest.length > 0) {
    await runBrand(place, { ...line, words: rest });
    return;
  }

  if (first === "brand") {
    process.stdout.write(COMPANY_HELP);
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
  printJson(await send(place, COMPANIES_REQUEST));
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = error instanceof CliError ? error.exitCode : EXIT_CODES.failed;
}
