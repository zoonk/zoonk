import { isJsonObject } from "@zoonk/utils/json";
import { type BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  sessionMiddleware,
} from "better-auth/api";
import {
  allowFirstPasskey,
  confirmPasskeyChange,
  createPasskeyChangeOptions,
  mayAddFirstPasskey,
  spendPasskeyConfirmation,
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
      message:
        "Confirm with a passkey you already have, or with a code we email for your first one.",
    });
  }
});

const allowFirstAfterCode = createAuthMiddleware(async (context) => {
  const { newSession } = context.context;

  if (newSession) {
    await allowFirstPasskey({ sessionId: newSession.session.id, userId: newSession.user.id });
  }
});

/**
 * Adding or deleting a passkey takes a confirmation from an existing one, which only the person
 * holding it can give. An account's first passkey takes a code just sent to its email.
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
      createPasskeyChangeOptions: createAuthEndpoint(
        "/passkey-change/options",
        { body: passkeyChangeSchema, method: "POST", use: [sessionMiddleware] },
        async (context) => {
          const { session, user } = context.context.session;
          const owner = { sessionId: session.id, userId: user.id };
          const options = await createPasskeyChangeOptions({ ...owner, change: context.body });

          return context.json({
            /** Without a passkey to confirm with, only a code we email can, unless one just did. */
            codeNeeded: !options && !(await mayAddFirstPasskey(owner)),
            options,
          });
        },
      ),
    },
    hooks: {
      after: [
        {
          handler: allowFirstAfterCode,
          matcher: (context) => context.path === "/sign-in/email-otp",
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
