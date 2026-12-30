import { type PasskeyOptions } from "@better-auth/passkey";
import { type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import {
  confirmPasskeyChange,
  deleteConfirmedPasskey,
  spendPasskeyConfirmation,
  startPasskeyChange,
} from "../passkeys/passkey-change";
import {
  PASSKEY_CHANGE_ERROR_CODES,
  passkeyChangeApprovalSchema,
  passkeyChangeSchema,
  passkeyDeletionSchema,
} from "../passkeys/passkey-change-contract";

function confirmationRequired() {
  return new APIError("FORBIDDEN", {
    code: PASSKEY_CHANGE_ERROR_CODES.confirmationRequired,
    message: "Confirm with a passkey you already have, or with a code we email you.",
  });
}

/**
 * Better Auth would ask for a session from the last day, and an app's lasts for months. This asks
 * for more, of the session it's about to save the passkey for: a confirmation only the person can
 * give. A hook before the request would see the cookie's session, while a token beside it decides
 * whose passkey is saved.
 */
export const confirmedRegistration = {
  afterVerification: async ({ ctx, user }) => {
    const sessionId = ctx.context.session?.session.id;

    if (
      !sessionId ||
      !(await spendPasskeyConfirmation({ sessionId, step: "add", userId: user.id }))
    ) {
      throw confirmationRequired();
    }
  },
  requireSession: false,
} satisfies PasskeyOptions["registration"];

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
        { body: passkeyChangeApprovalSchema, method: "POST", use: [sensitiveSessionMiddleware] },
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
      deleteConfirmedPasskey: createAuthEndpoint(
        "/passkey-change/delete",
        { body: passkeyDeletionSchema, method: "POST", use: [sensitiveSessionMiddleware] },
        async (context) => {
          const { session, user } = context.context.session;

          const outcome = await deleteConfirmedPasskey({
            passkeyId: context.body.passkeyId,
            sessionId: session.id,
            userId: user.id,
          });

          if (outcome.status === "unconfirmed") {
            throw confirmationRequired();
          }

          return context.json({
            deletedPasskey: outcome.status === "deleted" ? outcome.deletedPasskey : null,
          });
        },
      ),
      startPasskeyChange: createAuthEndpoint(
        "/passkey-change/options",
        { body: passkeyChangeSchema, method: "POST", use: [sensitiveSessionMiddleware] },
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
    id: "passkey-change",
  } satisfies BetterAuthPlugin;
}
