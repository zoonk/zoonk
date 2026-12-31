/* oxlint-disable no-console -- This CLI prints where the pictures went. */
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import {
  type IncomingMessage,
  type ServerResponse,
  createServer,
  request as send,
} from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { text } from "node:stream/consumers";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { getMailboxCaptureUrl, getServiceUrl } from "../../../scripts/dev/config.mts";
import { applyCommandExit, runForegroundCommand } from "../../../scripts/dev/process.mts";
import { readCode } from "../../../scripts/verify/sign-in.mts";
import { pick } from "../../../scripts/verify/viewports.mts";
import { androidDirectory, buildGradleCommand } from "./gradle-command.mts";

const repository = resolve(androidDirectory, "../..");

const BAD_GATEWAY = 502;
const MAX_NAME_LENGTH = 80;
const PHONE = "w411dp-h891dp-xxhdpi";

const LOOKS = {
  book: { fontScale: 1, isBook: true, qualifiers: "w852dp-h883dp-xhdpi" },
  "dark-phone": { fontScale: 1, isBook: false, qualifiers: "w411dp-h891dp-night-xxhdpi" },
  "dark-tablet": { fontScale: 1, isBook: false, qualifiers: "w1280dp-h800dp-land-night-xhdpi" },
  "large-text": { fontScale: 2, isBook: false, qualifiers: PHONE },
  phone: { fontScale: 1, isBook: false, qualifiers: PHONE },
  "phone-sideways": { fontScale: 1, isBook: false, qualifiers: "w891dp-h411dp-land-xxhdpi" },
  tablet: { fontScale: 1, isBook: false, qualifiers: "w1280dp-h800dp-land-xhdpi" },
  "tablet-portrait": { fontScale: 1, isBook: false, qualifiers: "w800dp-h1280dp-xhdpi" },
};

type Look = keyof typeof LOOKS;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The object's own keys.
const LOOK_NAMES = Object.keys(LOOKS) as Look[];

const USAGE = `Usage: pnpm android:capture <screen...> --out <folder> [options]

Draws pages of the real Android app on the JVM, without an emulator, against this checkout's
running API (pnpm dev main api), and writes each picture with its layout capture.

A screen is main's path, then what to tap on it: "/today", "/plan > Adjust plan > Done". Each tap
gets a picture of its own. "Your answer=a cloud" types into the field that says "Your answer".

  --email <address>   sign in as this learner, with the newest code in the dev mailbox
  --looks <list>      phone,tablet by default (${LOOK_NAMES.join(", ")})
  --answers <file>    answer the app's requests from the file's default export,
                      ({ method, path }) => ({ status, body }) or undefined for the real answer:
                      a failure, a limit or a state no learner has
  --locale <code>     the app's language (de, pt-rBR)`;

type Answer = (request: {
  method: string;
  path: string;
}) => { body: unknown; status: number } | undefined;

async function readAnswers(file: string | undefined): Promise<Answer | null> {
  if (!file) {
    return null;
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Checked below.
  const imported = (await import(pathToFileURL(resolve(file)).href)) as { default?: unknown };

  if (typeof imported.default !== "function") {
    throw new TypeError(`${file} must export a default function ({ method, path }).`);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The agent's own answers module.
  return imported.default as Answer;
}

async function signIn(apiUrl: string, email: string): Promise<string> {
  const since = Date.now();
  const address = email.trim().toLowerCase();

  const post = async (path: string, body: Record<string, string>) => {
    const response = await fetch(`${apiUrl}${path}`, {
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    if (!response.ok) {
      throw new Error(`${path} answered ${response.status}: ${await response.text()}`);
    }

    return response;
  };

  await post("/v1/email-sign-in-codes", { email: address });

  const code = await readCode({
    email: address,
    mailboxUrl: getMailboxCaptureUrl(
      getServiceUrl({ currentDirectory: repository, serviceName: "mailbox" }),
    ),
    since,
  });

  const response = await post("/v1/sessions/email-code", { code, email: address });
  const session: unknown = await response.json();

  if (!isJsonObject(session) || typeof session.token !== "string") {
    throw new Error("The local API signed the learner in without a token.");
  }

  return session.token;
}

/** Debug builds send every `localhost` name to the emulator's address for this machine, so the app calls this one, which passes each request on. */
async function serveApi(apiUrl: string, answer: Answer | null) {
  const pass = (request: IncomingMessage, response: ServerResponse) => {
    const method = request.method ?? "GET";
    const path = request.url ?? "/";
    const given = answer?.({ method, path });

    if (given) {
      response.writeHead(given.status, { "content-type": "application/json" });
      response.end(JSON.stringify(given.body));
      return;
    }

    // Compressed answers can't have the API's address replaced in them, and Node's fetch marks the
    // sign-in as a page's request, which the API refuses.
    const { "sec-fetch-mode": _mode, ...sent } = request.headers;
    const headers = { ...sent, "accept-encoding": "identity", host: new URL(apiUrl).host };
    const passed = send(new URL(path, apiUrl), { headers, method });
    request.pipe(passed);
    passed.on("error", () => response.destroy());
    response.on("close", () => passed.destroy());

    passed.on("response", (answered) => {
      const { "content-length": _length, ...kept } = answered.headers;
      response.writeHead(answered.statusCode ?? BAD_GATEWAY, kept);

      if (kept["content-type"]?.includes("json")) {
        void text(answered).then(
          (body) => response.end(body.replaceAll(apiUrl, address())),
          () => response.destroy(),
        );
      } else {
        answered.pipe(response);
      }
    });
  };

  const server = createServer(pass);

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  function address() {
    const bound = server.address();
    return `http://127.0.0.1:${bound !== null && typeof bound === "object" ? bound.port : 0}`;
  }

  return { close: () => server.close(), url: address() };
}

function toScreens(texts: string[], looks: Look[]) {
  return texts.flatMap((asked) => {
    const [path = "", ...taps] = asked.split(" > ").map((part) => part.trim());

    if (!path.startsWith("/")) {
      throw new Error(`"${asked}" must start with main's path, such as /today.\n\n${USAGE}`);
    }

    const name = [path, ...taps]
      .join("-")
      .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
      .replaceAll(/^-|-$/gu, "")
      .slice(0, MAX_NAME_LENGTH);

    return looks.map((look) => ({ look, name: name || "home", path, taps, ...LOOKS[look] }));
  });
}

async function capture() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      answers: { type: "string" },
      email: { type: "string" },
      help: { default: false, short: "h", type: "boolean" },
      locale: { type: "string" },
      looks: { default: "phone,tablet", type: "string" },
      out: { type: "string" },
    },
  });

  if (values.help || positionals.length === 0 || !values.out) {
    console.log(USAGE);
    process.exitCode = values.help ? 0 : 1;
    return;
  }

  const out = resolve(values.out);
  const screens = toScreens(positionals, pick(values.looks, LOOK_NAMES, "look"));
  const apiUrl = getServiceUrl({ currentDirectory: repository, serviceName: "api" });
  const api = await serveApi(apiUrl, await readAnswers(values.answers));
  const token = values.email ? await signIn(api.url, values.email) : null;
  const asked = await mkdtemp(join(tmpdir(), "zoonk-android-capture-"));

  try {
    await mkdir(out, { recursive: true });
    await writeFile(join(asked, "zoonk-local-api.properties"), `apiBaseUrl=${api.url}\n`);
    await writeFile(join(asked, "zoonk-screens.json"), JSON.stringify({ screens, token }));

    const gradle = buildGradleCommand({
      args: [
        "--console=plain",
        ":app:testDebugUnitTest",
        "--tests",
        "*AppScreenshots*",
        "--rerun",
        `-Pzoonk.shots=${out}`,
        `-Pzoonk.screens=${asked}`,
        ...(values.locale ? [`-Pzoonk.locale=${values.locale}`] : []),
      ],
      command: "./gradlew",
    });

    const result = await runForegroundCommand({
      args: [join(repository, "scripts/dev/queue.mts"), gradle.command, ...gradle.args],
      command: process.execPath,
      currentDirectory: androidDirectory,
      environment: process.env,
    });

    applyCommandExit(result);

    console.log(`Pictures: ${join(out, "app")}`);
  } finally {
    api.close();
    await rm(asked, { force: true, recursive: true });
  }
}

await capture();
