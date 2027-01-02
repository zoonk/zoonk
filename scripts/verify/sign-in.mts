import { setTimeout as delay } from "node:timers/promises";
import { type APIRequestContext, request } from "@playwright/test";
import { z } from "zod";
import { AUTH_BASE_PATH } from "../../apps/api/src/lib/auth-base-path.ts";
import { runInCore } from "../../apps/schools/e2e/run-in-core.ts";
import { getMailboxCaptureUrl, getServiceUrl } from "../dev/config.mts";
import { type Learner } from "./exposure.mts";
import { redactQuery } from "./requests.mts";

type StorageState = Awaited<ReturnType<APIRequestContext["storageState"]>>;

const BETTER_AUTH_DEFAULT_BASE_PATH = "/api/auth";
const CODE_TIMEOUT_MS = 15_000;
const CODE_POLL_MS = 500;

const mailboxSchema = z.object({
  emails: z.array(
    z.object({
      htmlBody: z.string().optional(),
      receivedAt: z.string(),
      textBody: z.string().optional(),
      to: z.string(),
    }),
  ),
});

const signedInSchema = z.object({
  user: z.object({ email: z.string(), id: z.string(), name: z.string() }),
});

export async function readCode({
  email,
  mailboxUrl,
  since,
}: {
  email: string;
  mailboxUrl: string;
  since: number;
}): Promise<string> {
  const deadline = Date.now() + CODE_TIMEOUT_MS;

  while (Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- Polls one mailbox until the code arrives.
    const response = await fetch(mailboxUrl);
    // oxlint-disable-next-line no-await-in-loop -- Polls one mailbox until the code arrives.
    const { emails } = mailboxSchema.parse(await response.json());

    const message = emails.find(
      (candidate) => candidate.to === email && Date.parse(candidate.receivedAt) >= since,
    );

    const code = /\b(?<code>\d{6})\b/u.exec(message?.textBody ?? message?.htmlBody ?? "")?.groups
      ?.code;

    if (code) {
      return code;
    }

    // oxlint-disable-next-line no-await-in-loop -- Waits between polls.
    await delay(CODE_POLL_MS);
  }

  throw new Error(`No sign-in code for ${email} reached ${mailboxUrl}.`);
}

function authPath(app: string) {
  return app === "api" ? AUTH_BASE_PATH : BETTER_AUTH_DEFAULT_BASE_PATH;
}

async function post(context: APIRequestContext, url: string, data: Record<string, string>) {
  const response = await context.post(url, { data });

  if (!response.ok()) {
    throw new Error(`${url} failed: ${response.status()} ${await response.text()}`);
  }

  return response;
}

async function signInWithCode({
  app,
  baseUrl,
  email,
  mailboxUrl,
}: {
  app: string;
  baseUrl: string;
  email: string;
  mailboxUrl: string;
}): Promise<{ learner: Learner; storageState: StorageState }> {
  // Better Auth keeps and mails addresses in lowercase.
  const address = email.trim().toLowerCase();

  const context = await request.newContext({
    baseURL: baseUrl,
    extraHTTPHeaders: { origin: new URL(baseUrl).origin },
  });

  try {
    const auth = authPath(app);
    const since = Date.now();

    await post(context, `${auth}/email-otp/send-verification-otp`, {
      email: address,
      type: "sign-in",
    });

    const otp = await readCode({ email: address, mailboxUrl, since });
    const response = await post(context, `${auth}/sign-in/email-otp`, { email: address, otp });
    const { user } = signedInSchema.parse(await response.json());

    return {
      learner: { email: user.email, id: user.id, name: user.name },
      storageState: await context.storageState(),
    };
  } finally {
    await context.dispose();
  }
}

/** These apps have no sign-in of their own: their `/login` brings the session over from the API, and on to this page. */
const AFTER_LOGIN = new Map([
  ["schools", "/today"],
  ["sites", "/dashboard"],
  ["teams", "/c"],
]);

async function openAppSession({
  baseUrl,
  next,
  storageState,
}: {
  baseUrl: string;
  next: string;
  storageState: StorageState;
}): Promise<StorageState> {
  const context = await request.newContext({ storageState });

  try {
    const response = await context.get(new URL(`/login?next=${next}`, baseUrl).href);

    // A login that fails stays on the API's own pages.
    if (!response.ok() || new URL(response.url()).origin !== new URL(baseUrl).origin) {
      throw new Error(
        `Signing in to ${baseUrl} ended at ${redactQuery(response.url())} with ${response.status()}.`,
      );
    }

    return await context.storageState();
  } finally {
    await context.dispose();
  }
}

const schoolViewer = z.object({
  names: z.array(z.string()),
  schools: z.array(z.string()),
  session: z
    .object({ cookie: z.string(), id: z.string(), name: z.string(), token: z.string() })
    .optional(),
});

export async function signIn({
  app,
  baseUrl,
  checkout,
  email,
}: {
  app: string;
  baseUrl: string;
  checkout: string;
  email: string;
}): Promise<{ learner: Learner; storageState: StorageState }> {
  const serviceUrl = (serviceName: string) =>
    getServiceUrl({ currentDirectory: checkout, serviceName });

  const mailboxUrl = getMailboxCaptureUrl(serviceUrl("mailbox"));

  const next = AFTER_LOGIN.get(app);

  if (!next) {
    return signInWithCode({ app, baseUrl, email, mailboxUrl });
  }

  const school =
    app === "schools"
      ? schoolViewer.parse(JSON.parse(await runInCore("school-viewer.ts", email, checkout)))
      : undefined;

  if (school?.session) {
    const { cookie, id, name, token } = school.session;

    const storageState: StorageState = {
      cookies: [
        {
          domain: new URL(baseUrl).hostname,
          expires: -1,
          httpOnly: true,
          name: cookie,
          path: "/",
          sameSite: "Lax",
          secure: true,
          value: token,
        },
      ],
      origins: [],
    };

    return {
      learner: { id, name, schoolNames: school.names, schools: school.schools },
      storageState,
    };
  }

  const { learner, storageState } = await signInWithCode({
    app: "api",
    baseUrl: serviceUrl("api"),
    email,
    mailboxUrl,
  });

  return {
    learner: { ...learner, schoolNames: school?.names, schools: school?.schools },
    storageState: await openAppSession({ baseUrl, next, storageState }),
  };
}
