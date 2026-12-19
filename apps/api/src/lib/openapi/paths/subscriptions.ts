import {
  appleSubscriptionNotificationSchema,
  appleSubscriptionRequestSchema,
} from "@zoonk/core/subscriptions/apple-contract";
import {
  googlePlayNotificationSchema,
  googlePlaySubscriptionRequestSchema,
} from "@zoonk/core/subscriptions/google-play-contract";
import {
  badRequestResponse,
  conflictResponse,
  errorResponse,
  internalErrorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";
import {
  freePlanResponseSchema,
  storeSubscriptionResponseSchema,
  stripeSubscriptionCancellationReceiptSchema,
  stripeSubscriptionCancellationSchema,
} from "../schemas/subscriptions";
import { PUBLIC_SECURITY } from "../security";

export const subscriptionPaths = {
  "/free-plan": {
    get: {
      operationId: "getFreePlan",
      responses: {
        "200": jsonResponse(freePlanResponseSchema, "The free plan's limits"),
        "500": internalErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get the free plan",
    },
  },
  "/me/subscriptions/apple": {
    post: {
      operationId: "createAppleSubscription",
      requestBody: jsonBody(appleSubscriptionRequestSchema),
      responses: {
        "200": jsonResponse(
          storeSubscriptionResponseSchema,
          "Current account state after durable App Store reconciliation",
        ),
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "409": conflictResponse,
      },
      summary: "Reconcile an App Store subscription",
    },
  },
  "/me/subscriptions/google": {
    post: {
      description:
        "The app sets the learner's user id as the purchase's obfuscatedAccountId; a purchase made for another account, or replacing one that belongs to another account, is refused, and one made in the Play Store, which names no account, becomes the learner's. Zoonk acknowledges the purchase, so the app doesn't.",
      operationId: "createGooglePlaySubscription",
      requestBody: jsonBody(googlePlaySubscriptionRequestSchema),
      responses: {
        "200": jsonResponse(
          storeSubscriptionResponseSchema,
          "Current account state after durable Google Play reconciliation",
        ),
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "409": conflictResponse,
      },
      summary: "Reconcile a Google Play subscription",
    },
  },
  "/me/subscriptions/stripe/cancellation": {
    delete: {
      description:
        "Keep Plus: turns a stopped renewal back on, so Plus renews as before. Only while the saved website state is ending.",
      operationId: "resumeStripeSubscription",
      responses: {
        "204": { description: "Plus renews again" },
        "401": unauthorizedResponse,
        "404": errorResponse("A signed-in guest has no website subscription"),
        "409": errorResponse(
          "Plus isn't set to end with its paid period; read the saved state again",
        ),
        "500": internalErrorResponse,
      },
      summary: "Keep a web subscription",
    },
    get: {
      description:
        "The saved website subscription, including unpaid renewals and website billing alongside a newer store purchase. Store subscriptions are managed in their store.",
      operationId: "getStripeSubscriptionCancellation",
      responses: {
        "200": jsonResponse(
          stripeSubscriptionCancellationSchema,
          "Saved website subscription state",
        ),
        "401": unauthorizedResponse,
        "404": errorResponse("No website subscription, including signed-in guests"),
        "500": internalErrorResponse,
      },
      summary: "Read a web subscription",
    },
    post: {
      description:
        "Stops the renewal in Stripe. Plus stays until the end of the paid period. An unpaid or past-due renewal ends immediately to stop charge retries.",
      operationId: "cancelStripeSubscription",
      responses: {
        "200": jsonResponse(stripeSubscriptionCancellationReceiptSchema, "Canceled"),
        "401": unauthorizedResponse,
        "404": errorResponse("A signed-in guest has no website subscription"),
        "409": errorResponse("No renewing web subscription to cancel; read the saved state again"),
        "500": internalErrorResponse,
      },
      summary: "Cancel a web subscription",
    },
  },
  "/subscriptions/apple/notifications": {
    post: {
      operationId: "createAppleSubscriptionNotification",
      requestBody: jsonBody(appleSubscriptionNotificationSchema),
      responses: {
        "204": { description: "Notification reconciled or acknowledged" },
        "400": badRequestResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Receive an App Store Server Notification",
    },
  },
  "/subscriptions/google/notifications": {
    post: {
      description:
        "Pub/Sub push endpoint, authenticated by the Google-signed OIDC token in the Authorization header.",
      operationId: "createGooglePlayNotification",
      requestBody: jsonBody(googlePlayNotificationSchema),
      responses: {
        "204": { description: "Notification reconciled or acknowledged" },
        "400": badRequestResponse,
        "401": unauthorizedResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Receive a Google Play Real-time Developer Notification",
    },
  },
};
