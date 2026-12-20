import {
  studyReminderOfferClaimSchema,
  studyReminderOfferResultSchema,
  studyReminderPhoneSchema,
  studyReminderResponseSchema,
  studyReminderUpdateSchema,
} from "@zoonk/core/reminders/study-reminder-contract";
import { z } from "zod";
import { accessErrorCodes } from "../../access-error-codes";
import {
  authenticatedErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import {
  studyReminderUnsubscribeQuerySchema,
  studyReminderUnsubscribeResponseSchema,
} from "../schemas/study-reminder";
import { PUBLIC_SECURITY } from "../security";

const reminderResponse = {
  content: { "application/json": { schema: studyReminderResponseSchema } },
  description: "Every reminder setting as saved",
};

const oneClickBodySchema = z
  .object({ "List-Unsubscribe": z.literal("One-Click") })
  .meta({ id: "StudyReminderOneClickUnsubscribe" });

export const studyReminderPaths = {
  "/me/study-reminder": {
    get: {
      description:
        "One reminder a day, by email and by push to one phone, each on or off. Reading never saves anything.",
      operationId: "getCurrentUserStudyReminder",
      responses: { "200": reminderResponse, "401": unauthorizedResponse },
      summary: "Get current user's study reminder",
    },
    patch: {
      description:
        "Send only the fields the learner changed, with the app's language. A language alone changes nothing until reminders are saved once.",
      operationId: "updateCurrentUserStudyReminder",
      requestBody: jsonBody(studyReminderUpdateSchema),
      responses: {
        "200": reminderResponse,
        ...authenticatedErrors,
        "422": errorResponse(
          `A guest turned email on (${accessErrorCodes.accountRequired}), push was turned on with no phone selected (${accessErrorCodes.phoneRequired}), or the time isn't on a quarter hour (${accessErrorCodes.timeNotOnQuarterHour}).`,
        ),
      },
      summary: "Update current user's study reminder",
    },
  },
  "/me/study-reminder/offer": {
    post: {
      description:
        "A learner's offer is claimed once: `claimed` is true only for the call that claimed it.",
      operationId: "claimCurrentUserStudyReminderOffer",
      requestBody: jsonBody(studyReminderOfferClaimSchema),
      responses: {
        "200": jsonResponse(
          studyReminderOfferResultSchema,
          "Whether this call marked the offer shown",
        ),
        ...authenticatedErrors,
      },
      summary: "Claim the study reminder offer",
    },
  },
  "/me/study-reminder/phone": {
    put: {
      description:
        "Makes this phone the one push goes to (Use this phone), or refreshes its token when it changes. The phone is bound to the calling session: signing out or session expiry disconnects it. Push stays as it was; turn it on with PATCH. Another account that had this device token loses it.",
      operationId: "selectCurrentUserStudyReminderPhone",
      requestBody: jsonBody(studyReminderPhoneSchema),
      responses: { "200": reminderResponse, ...authenticatedErrors },
      summary: "Select the phone for study reminders",
    },
  },
  "/unsubscribe/study-reminders": {
    get: {
      description:
        "The reminder email's List-Unsubscribe link opened in a browser. Changes nothing: it redirects to Main's page, whose button turns email reminders off.",
      operationId: "openStudyReminderUnsubscribe",
      requestParams: { query: studyReminderUnsubscribeQuerySchema },
      responses: {
        "303": { description: "Main's unsubscribe page" },
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Open the study reminder unsubscribe page",
    },
    post: {
      description:
        "RFC 8058 one-click unsubscribe from the mailbox: turns the token's account's email reminders off, and only that. Repeating it succeeds.",
      operationId: "unsubscribeStudyReminderEmail",
      requestBody: {
        content: { "application/x-www-form-urlencoded": { schema: oneClickBodySchema } },
      },
      requestParams: { query: studyReminderUnsubscribeQuerySchema },
      responses: {
        "200": jsonResponse(studyReminderUnsubscribeResponseSchema, "Email reminders are off"),
        "400": errorResponse("The token isn't valid (INVALID_UNSUBSCRIBE_TOKEN), or it's missing."),
      },
      security: PUBLIC_SECURITY,
      summary: "Unsubscribe from study reminder email",
    },
  },
};
