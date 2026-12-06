import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { loginCommand, resolveApiOrigin } from "./api-origin.ts";
import { type ApiRequest, WHOAMI_REQUEST, parseInvocation } from "./args.ts";
import { runClipAudit } from "./audit-clips.ts";
import { credentialsPath } from "./credentials.ts";
import { CliError, EXIT_CODES } from "./errors.ts";
import { runExamNameRepair } from "./exam-name-repair.ts";
import { HELP } from "./help.ts";
import {
  BAD_REQUEST,
  FORBIDDEN,
  type HttpResult,
  UNAUTHORIZED,
  unexpectedResponse,
} from "./http.ts";
import { runLessonActivities } from "./lesson-activities.ts";
import { logIn, logOut } from "./login.ts";
import { type Note } from "./notes.ts";
import { type OutputShape, shapeOutput } from "./output.ts";
import { notLoggedIn, sendAuthorized } from "./session.ts";

function apiError({ origin, result }: { origin: string; result: HttpResult }): CliError {
  if (result.status === UNAUTHORIZED) {
    return notLoggedIn(origin);
  }

  const error =
    isJsonObject(result.body) && isJsonObject(result.body.error) ? result.body.error : null;

  if (result.status === FORBIDDEN && error?.code === "SCOPE_REQUIRED") {
    return new CliError(
      `This login to ${origin} can only read. Log in again to propose fixes or start staff jobs: ` +
        `\`${loginCommand(origin)}\`.`,
    );
  }

  if (result.status === FORBIDDEN && error?.code === "REPAIR_SCOPE_REQUIRED") {
    return new CliError(
      `Log in to ${origin} with repair access: \`${loginCommand(origin)} --repair\`.`,
    );
  }

  if (result.status === FORBIDDEN && error?.code !== "NOT_PROPOSER") {
    return new CliError(
      `This login to ${origin} has no staff access. Log in with a Zoonk staff account: ` +
        `\`${loginCommand(origin)}\`.`,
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
  const result = await sendAuthorized({ file, origin, request });

  if (!result.ok) {
    throw apiError({ origin, result });
  }

  if (!isJsonObject(result.body)) {
    throw unexpectedResponse(result);
  }

  return result.body;
}

function printJson(body: unknown) {
  process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
}

async function runRequest({
  file,
  note,
  origin,
  request,
  shape,
}: {
  file: string;
  note?: Note;
  origin: string;
  request: ApiRequest;
  shape?: OutputShape;
}) {
  const body = await sendJson({ file, origin, request });
  printJson(shapeOutput({ body, shape }));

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

  const origin = resolveApiOrigin(apiUrl ?? process.env.ZOONK_API_URL);
  const file = credentialsPath(process.env);

  if (command.name === "logout") {
    await logOut({ file, origin });
    return;
  }

  if (command.name === "login") {
    await logIn({ file, origin, repair: command.repair });
    await runRequest({ file, origin, request: WHOAMI_REQUEST });
    return;
  }

  if (command.name === "auditClips") {
    printJson(
      await runClipAudit({ command, send: (request) => sendJson({ file, origin, request }) }),
    );

    return;
  }

  if (command.name === "examNameRepair") {
    printJson(
      await runExamNameRepair({ command, send: (request) => sendJson({ file, origin, request }) }),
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
