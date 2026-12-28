import { isJsonObject } from "@zoonk/utils/json";
import { type BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  sessionMiddleware,
} from "better-auth/api";
import {
  FRESH_LOGIN_MS,
  confirmPasskeyChange,
  rememberFreshLogin,
  spendPasskeyConfirmation,
  startPasskeyChange,
} from "../passkeys/passkey-change";
import {
  PASSKEY_CHANGE_ERROR_CODES,
  passkeyChangeApprovalSchema,
  passkeyChangeSchema,
} from "../passkeys/passkey-change-contract";
import { requireWebSession } from "../request-guards/web-session";

const REGISTRATION_STEPS = {
  "/passkey/generate-register-options": "add",
  "/passkey/verify-registration": "register",
} as const;

function isRegistrationPath(path?: string): path is keyof typeof REGISTRATION_STEPS {
  return path !== undefined && path in REGISTRATION_STEPS;
}

function readStep(context: { body?: unknown; path?: string }) {
  if (isRegistrationPath(context.path)) {
    return REGISTRATION_STEPS[context.path];
  }

  const id = isJsonObject(context.body) ? context.body.id : null;
  return typeof id === "string" ? (`delete:${id}` as const) : null;
}

const requireConfirmation = createAuthMiddleware(async (context) => {
  const session = await requireWebSession(context);
  const step = readStep(context);

  // The passkey plugin's own endpoint answers a malformed body.
  if (!step) {
    return;
  }

  if (
    !(await spendPasskeyConfirmation({
      sessionId: session.session.id,
      step,
      userId: session.user.id,
    }))
  ) {
    throw new APIError("FORBIDDEN", {
      code: PASSKEY_CHANGE_ERROR_CODES.confirmationRequired,
      message: "Confirm with a passkey you already have, or with a code we email you.",
    });
  }
});

const EMAIL_CODE_PATH = "/sign-in/email-otp";

/**
 * Google and Apple may log a browser in with one press and nobody's face or code, so theirs counts
 * only as the account is made, when it has nothing yet to protect.
 */
const rememberLogin = createAuthMiddleware(async (context) => {
  const { newSession } = context.context;

  if (!newSession) {
    return;
  }

  const { session, user } = newSession;
  const isNewAccount = Date.now() - new Date(user.createdAt).getTime() < FRESH_LOGIN_MS;

  if (context.path === EMAIL_CODE_PATH || isNewAccount) {
    await rememberFreshLogin({ sessionId: session.id, userId: user.id });
  }
});

/**
 * Adding or deleting a passkey takes a confirmation that only the person can give: one of their
 * passkeys, or a code just sent to their email. Someone who approves changes with theirs gives the
 * code only for a first one.
 */
export function passkeyChangePlugin() {
  return {
    endpoints: {
      confirmPasskeyChange: createAuthEndpoint(
        "/passkey-change/approval",
        { body: passkeyChangeApprovalSchema, method: "POST", use: [sessionMiddleware] },
        async (context) => {
          const confirmed = await confirmPasskeyChange({
            ...context.body,
            sessionId: context.context.session.session.id,
            userId: context.context.session.user.id,
          });

          if (!confirmed) {
            throw new APIError("FORBIDDEN", {
              code: PASSKEY_CHANGE_ERROR_CODES.confirmationInvalid,
              message: "This isn't one of your passkeys confirming this change.",
            });
          }

          return context.json({ confirmed });
        },
      ),
      startPasskeyChange: createAuthEndpoint(
        "/passkey-change/options",
        { body: passkeyChangeSchema, method: "POST", use: [sessionMiddleware] },
        async (context) => {
          const { session, user } = context.context.session;

          return context.json(
            await startPasskeyChange({
              change: context.body,
              sessionId: session.id,
              userId: user.id,
            }),
          );
        },
      ),
    },
    hooks: {
      after: [
        {
          handler: rememberLogin,
          matcher: (context) =>
            context.path === EMAIL_CODE_PATH || context.path === "/callback/:id",
        },
      ],
      before: [
        {
          handler: requireConfirmation,
          matcher: (context) =>
            isRegistrationPath(context.path) || context.path === "/passkey/delete-passkey",
        },
      ],
    },
    id: "passkey-change",
  } satisfies BetterAuthPlugin;
}
