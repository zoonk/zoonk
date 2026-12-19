import {
  newsletterResponseSchema,
  newsletterUpdateSchema,
} from "@zoonk/core/newsletter/newsletter-contract";
import { accessErrorCodes } from "../../access-error-codes";
import {
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const newsletterResponse = {
  content: { "application/json": { schema: newsletterResponseSchema } },
  description: "Whether the account's address gets the newsletter",
};

const accountRequiredResponse = {
  ...unprocessableEntityResponse,
  description: `A guest, or an account whose email isn't verified (${accessErrorCodes.accountRequired}).`,
};

export const newsletterPaths = {
  "/me/newsletter": {
    get: {
      description:
        "Whether the account's verified email address gets Zoonk's newsletter, including an address first given on the blog. Reading never saves anything.",
      operationId: "getCurrentUserNewsletter",
      responses: {
        "200": newsletterResponse,
        "401": unauthorizedResponse,
        "422": accountRequiredResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get current user's newsletter subscription",
      tags: ["Account"],
    },
    patch: {
      description:
        "Turns the newsletter on or off for the account's verified email address, with the app's language. Off is kept, so an address given again on the blog stays off until the account turns it on.",
      operationId: "updateCurrentUserNewsletter",
      requestBody: {
        content: { "application/json": { schema: newsletterUpdateSchema } },
        required: true,
      },
      responses: {
        "200": newsletterResponse,
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "422": accountRequiredResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Update current user's newsletter subscription",
      tags: ["Account"],
    },
  },
};
