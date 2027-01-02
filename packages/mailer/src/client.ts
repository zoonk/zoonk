import { getEnvironment } from "@zoonk/utils/environment";
import { type SafeReturn, toError } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

const apiUrl = "https://api.zeptomail.com/v1.1/email";
const localInboxUrl = process.env.MAILBOX_URL || "http://127.0.0.1:3202/api/emails";

/** Study reminders go through their own ZeptoMail mail agent, so their reputation stays apart from sign-in codes. */
const SENDERS = {
  hello: { address: "hello@zoonk.com", apiKeyName: "MAILER_API_KEY" },
  reminders: { address: "reminders@zoonk.com", apiKeyName: "MAILER_REMINDERS_API_KEY" },
} as const;

/**
 * Domains that never take mail: the ones RFC 2606 and RFC 6761 reserve, and the accounts Google
 * Play's pre-launch robots sign in with. ZeptoMail blocks an account whose hard bounces pass 5%.
 */
const UNDELIVERABLE_DOMAIN =
  /(?:^|\.)(?:example|invalid|localhost|test|example\.(?:com|net|org)|cloudtestlabaccounts\.com)$/u;

type SendEmailParams = {
  to: string;
  subject: string;
  htmlBody?: string;
  textBody?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  /** Ours for this email, to find it by in their log. It doesn't keep a second one from leaving. */
  reference?: string;
  sender?: keyof typeof SENDERS;
  /** Whom it says it's from, over our own address: a school's families don't know Zoonk. */
  fromName?: string;
  /** Gives up after this long, not knowing whether it went. */
  timeoutMs?: number;
};

/** ZeptoMail refused the email; its status and `Retry-After` let the caller decide whether to try again. */
export class MailerError extends Error {
  readonly retryAfter: string | null;
  readonly status: number;

  constructor({ retryAfter, status }: { retryAfter: string | null; status: number }) {
    super(`Email send failed with status ${status}`);
    this.name = "MailerError";
    this.retryAfter = retryAfter;
    this.status = status;
  }
}

export async function sendEmail(params: SendEmailParams): Promise<SafeReturn<Response>> {
  const {
    fromName = "Zoonk",
    headers,
    htmlBody,
    reference,
    replyTo,
    sender = "hello",
    subject,
    textBody,
    timeoutMs,
    to,
  } = params;

  const { address, apiKeyName } = SENDERS[sender];
  const apiKey = process.env[apiKeyName];

  if (!apiKey) {
    return handleMissingMailerApiKey(params);
  }

  if (isUndeliverable(to)) {
    return { data: Response.json({ ok: true }), error: null };
  }

  try {
    const response = await fetch(apiUrl, {
      body: JSON.stringify({
        from: { address, name: fromName },
        ...(htmlBody && { htmlBody }),
        ...(textBody && { textbody: textBody }),
        ...(replyTo && { reply_to: [{ address: replyTo }] }),
        ...(headers && { mime_headers: headers }),
        ...(reference && { client_reference: reference }),
        subject,
        to: [{ email_address: { address: to } }],
      }),
      headers: {
        Accept: "application/json",
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      method: "POST",
      ...(timeoutMs && { signal: AbortSignal.timeout(timeoutMs) }),
    });

    if (!response.ok) {
      logWarning("ZeptoMail refused an email", {
        body: await response.text(),
        status: response.status,
      });

      return {
        data: null,
        error: new MailerError({
          retryAfter: response.headers.get("Retry-After"),
          status: response.status,
        }),
      };
    }

    return { data: response, error: null };
    // oxlint-disable-next-line zoonk/no-silent-catch -- Returned as the result's error, which every caller decides.
  } catch (error) {
    return { data: null, error: toError(error) };
  }
}

/**
 * The store reviewers' login has no mailbox, and a preview sends through production's account, so
 * a made-up address there would count against learners' sign-in codes.
 */
function isUndeliverable(address: string): boolean {
  const email = address.trim().toLowerCase();
  const domain = email.split("@").at(-1) ?? "";

  return (
    UNDELIVERABLE_DOMAIN.test(domain) ||
    email === process.env.STORE_REVIEW_EMAIL?.toLowerCase() ||
    (getEnvironment() === "preview" && domain !== "zoonk.com")
  );
}

/** Outside development, a missing key fails instead of logging the email, so sign-in codes never reach logs. */
async function handleMissingMailerApiKey(params: SendEmailParams): Promise<SafeReturn<Response>> {
  if (getEnvironment() === "development") {
    return captureDevelopmentEmail(params);
  }

  if (getEnvironment() === "e2e") {
    return { data: Response.json({ ok: true }), error: null };
  }

  const error = new Error(
    `${SENDERS[params.sender ?? "hello"].apiKeyName} is required to send email outside development.`,
  );

  return { data: null, error };
}

async function captureDevelopmentEmail(params: SendEmailParams): Promise<SafeReturn<Response>> {
  try {
    const response = await fetch(localInboxUrl, {
      body: JSON.stringify(params),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    if (!response.ok) {
      const error = new Error(`Local email capture failed: ${response.statusText}`);

      logWarning(error.message);

      return { data: null, error };
    }

    return { data: response, error: null };
  } catch (error) {
    const normalizedError = toError(error);

    logWarning(`Local email inbox is unavailable at ${localInboxUrl}. Run pnpm dev to start it.`);

    return { data: null, error: normalizedError };
  }
}
