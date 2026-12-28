import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { loginCommand, resolveApiOrigin } from "./api-origin.ts";
import { WHOAMI_REQUEST, parseInvocation } from "./args.ts";
import { credentialsPath } from "./credentials.ts";
import { runDisputedTakes } from "./disputed-takes.ts";
import { runDrawings } from "./drawings.ts";
import { CliError, EXIT_CODES } from "./errors.ts";
import { HELP } from "./help.ts";
import {
  type ApiRequest,
  BAD_REQUEST,
  FORBIDDEN,
  type HttpResult,
  UNAUTHORIZED,
  unexpectedResponse,
} from "./http.ts";
import { runLessonActivities } from "./lesson-activities.ts";
import { runLoadSchools } from "./load-schools.ts";
import { logIn, logOut } from "./login.ts";
import { type Note } from "./notes.ts";
import { STAFF } from "./program.ts";
import { runRepairPages } from "./repair-pages.ts";
import { notLoggedIn, sendAuthorized } from "./session.ts";

function apiError({ origin, result }: { origin: string; result: HttpResult }): CliError {
  if (result.status === UNAUTHORIZED) {
    return notLoggedIn({ origin, program: STAFF });
  }

  const error =
    isJsonObject(result.body) && isJsonObject(result.body.error) ? result.body.error : null;

  if (result.status === FORBIDDEN && error?.code === "SCOPE_REQUIRED") {
    return new CliError(
      `This login to ${origin} was approved before staff logins could do this. Log in again: ` +
        `\`${loginCommand(origin, STAFF)}\`.`,
    );
  }

  if (result.status === FORBIDDEN && error?.code !== "NOT_PROPOSER") {
    return new CliError(
      `This login to ${origin} has no staff access. Log in with a Zoonk staff account: ` +
        `\`${loginCommand(origin, STAFF)}\`.`,
    );
  }

  if (typeof error?.message !== "string") {
    return unexpectedResponse(result);
  }

  const details = error.details === undefined ? "" : `\n${JSON.stringify(error.details, null, 2)}`;

  return new CliError(
    `${error.message}${details}`,
    result.status === BAD_REQUEST ? EXIT_CODES.usage : EXIT_CODES.failed,
  );
}

async function sendJson({
  file,
  origin,
  request,
}: {
  file: string;
  origin: string;
  request: ApiRequest;
}): Promise<Record<string, unknown>> {
  const result = await sendAuthorized({ file, origin, program: STAFF, request });

  if (!result.ok) {
    throw apiError({ origin, result });
  }

  if (!isJsonObject(result.body)) {
    throw unexpectedResponse(result);
  }

  return result.body;
}

async function sendFile({
  file,
  origin,
  path,
}: {
  file: string;
  origin: string;
  path: string;
}): Promise<Uint8Array> {
  const result = await sendAuthorized({
    file,
    origin,
    program: STAFF,
    read: "bytes",
    request: { method: "GET", path },
  });

  if (!result.ok) {
    throw apiError({ origin, result });
  }

  if (!result.bytes) {
    throw unexpectedResponse(result);
  }

  return result.bytes;
}

function printJson(body: unknown) {
  process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
}

async function runRequest({
  file,
  note,
  origin,
  request,
  shape = (body) => body,
}: {
  file: string;
  note?: Note;
  origin: string;
  request: ApiRequest;
  shape?: (body: Record<string, unknown>) => unknown;
}) {
  const body = await sendJson({ file, origin, request });
  printJson(shape(body));

  if (note) {
    process.stderr.write(`${note(body)}\n`);
  }
}

async function run(argv: string[]) {
  const { apiUrl, command } = parseInvocation(argv);

  if (command.name === "help") {
    process.stdout.write(HELP);
    return;
  }

  const origin = resolveApiOrigin(apiUrl ?? process.env.ZOONK_API_URL, STAFF);
  const file = credentialsPath(process.env, STAFF);

  if (command.name === "logout") {
    await logOut({ file, origin, program: STAFF });
    return;
  }

  if (command.name === "login") {
    await logIn({ file, origin, program: STAFF });
    await runRequest({ file, origin, request: WHOAMI_REQUEST });
    return;
  }

  if (command.name === "disputedTakes") {
    printJson(
      await runDisputedTakes({
        send: (request) => sendJson({ file, origin, request }),
        sendFile: (path) => sendFile({ file, origin, path }),
      }),
    );

    return;
  }

  if (command.name === "drawings") {
    await runDrawings({
      command,
      print: printJson,
      send: (request) => sendJson({ file, origin, request }),
    });

    return;
  }

  if (command.name === "repair") {
    printJson(
      await runRepairPages({
        apply: command.apply,
        body: command.body,
        path: command.path,
        send: (request) => sendJson({ file, origin, request }),
      }),
    );

    return;
  }

  if (command.name === "lessonActivities") {
    printJson(
      await runLessonActivities({
        command,
        send: (request) => sendJson({ file, origin, request }),
      }),
    );

    return;
  }

  if (command.name === "loadSchools") {
    printJson(
      await runLoadSchools({ command, send: (request) => sendJson({ file, origin, request }) }),
    );

    return;
  }

  await runRequest({
    file,
    note: command.note,
    origin,
    request: command.request,
    shape: command.shape,
  });
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = error instanceof CliError ? error.exitCode : EXIT_CODES.failed;
}
