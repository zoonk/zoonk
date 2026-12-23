import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { ACCESS_ERROR_CODES } from "../access-contract";
import { isAccountDeletionCleanupReady } from "../account-deletion";
import { getActiveSubscriptionQuery } from "../active-subscription";
import { findRequestGuest } from "../guests/guest-request";
import { linkGuestAccount } from "../guests/link-guest-account";
import { profileUpdateSchema } from "../profile-update";
import { requireWebSession } from "../request-guards/web-session";

/**
 * Staff authority (admin role, not banned) is provisioned outside browser sessions, and a staff
 * session alone can't act on anyone's account: the apps call none of the admin plugin's endpoints,
 * several (role, ban, unban, user updates) can grant or restore staff access, and impersonation would
 * hand the session a learner's whole account without a passkey. Admin's account writes go through
 * core, which asks for one. Stopping an impersonation that already started stays open: it only
 * ends it.
 */
const guardStaffAuthority = createAuthMiddleware(async () => {
  throw new APIError("FORBIDDEN", {
    code: "STAFF_AUTHORITY_LOCKED",
    message: "Staff accounts and other people's accounts can't change here.",
  });
});

/** One Plus per learner: the answer names where the learner's Plus is managed. */
const guardPlusPurchase = createAuthMiddleware(async (context) => {
  const session = await requireWebSession(context);

  if (session.user.isAnonymous) {
    throw new APIError("FORBIDDEN", {
      code: ACCESS_ERROR_CODES.guestPurchaseNotAllowed,
      message: "Create an account before subscribing.",
    });
  }

  const plus = await prisma.subscription.findFirst(
    getActiveSubscriptionQuery({ now: new Date(), userId: session.user.id }),
  );

  if (plus) {
    throw new APIError("CONFLICT", {
      code: ACCESS_ERROR_CODES.plusAlreadyActive,
      message: "You already have Plus.",
      provider: plus.provider,
    });
  }
});

/**
 * A brand's slug and kind are in all its courses' public addresses. Moving or deleting a brand
 * needs a migration with redirects and cache expiry that doesn't exist yet.
 */
const guardBrandAddress = createAuthMiddleware(async (context) => {
  const body: unknown = context.body;
  const data = isJsonObject(body) ? body.data : null;
  const sendsAddress = isJsonObject(data) && ("slug" in data || "kind" in data);

  if (context.path === "/organization/delete" || sendsAddress) {
    throw new APIError("FORBIDDEN", {
      code: ACCESS_ERROR_CODES.brandAddressLocked,
      message: "Brand addresses can't change here.",
    });
  }
});

/**
 * Better Auth hands each field to the database as sent, so an object such as `{ "set": "…" }` would
 * become a Prisma update that skips every check written for text.
 */
const guardProfileUpdate = createAuthMiddleware(async (context) => {
  if (!profileUpdateSchema.safeParse(context.body).success) {
    throw new APIError("BAD_REQUEST", {
      code: ACCESS_ERROR_CODES.invalidProfileUpdate,
      message: "Only your name and username can change here, each as text.",
    });
  }
});

/**
 * Core's deletion captures the provider cleanup result, so only that path may reach Better Auth's
 * deletion endpoint.
 */
const guardAccountDeletion = createAuthMiddleware(async () => {
  if (!isAccountDeletionCleanupReady()) {
    throw new APIError("FORBIDDEN", {
      code: ACCESS_ERROR_CODES.accountDeletionElsewhere,
      message: "Delete your account in Zoonk's settings.",
    });
  }
});

/** The anonymous plugin's link hook doesn't see one-time token sign-ins, which is how apps get a central-host session. */
const linkGuestAfterTokenSignIn = createAuthMiddleware(async (context) => {
  const newSession = context.context.newSession;

  if (!newSession || newSession.user.isAnonymous) {
    return;
  }

  const guestSession = await findRequestGuest(context);

  if (!guestSession || guestSession.user.id === newSession.user.id) {
    return;
  }

  await linkGuestAccount({
    account: newSession.user,
    guestSessionId: guestSession.id,
    guestUserId: guestSession.user.id,
    sessionId: newSession.session.id,
  });
});

export function accessGuardsPlugin() {
  return {
    hooks: {
      after: [
        {
          handler: linkGuestAfterTokenSignIn,
          matcher: (context) => context.path === "/one-time-token/verify",
        },
      ],
      before: [
        {
          handler: guardStaffAuthority,
          matcher: (context) =>
            context.path?.startsWith("/admin/") === true &&
            context.path !== "/admin/stop-impersonating",
        },
        {
          handler: guardPlusPurchase,
          matcher: (context) => context.path === "/subscription/upgrade",
        },
        {
          handler: guardAccountDeletion,
          matcher: (context) => context.path?.startsWith("/delete-user") === true,
        },
        { handler: guardProfileUpdate, matcher: (context) => context.path === "/update-user" },
        {
          handler: guardBrandAddress,
          matcher: (context) =>
            context.path === "/organization/update" || context.path === "/organization/delete",
        },
      ],
    },
    id: "access-guards",
  } satisfies BetterAuthPlugin;
}
