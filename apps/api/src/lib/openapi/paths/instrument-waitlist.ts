import { instrumentWaitlistJoinSchema } from "@zoonk/core/instrument-waitlist/instrument-waitlist-contract";
import { accessErrorCodes } from "../../access-error-codes";
import {
  instrumentWaitlistEntryResponseSchema,
  instrumentWaitlistResponseSchema,
} from "../schemas/instrument-waitlist";
import { instrumentWaitlistEntryPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";

/**
 * Only the iPhone and Android store builds up to v2.13.0 call these operations: the web and newer
 * apps have no waitlist. The operations, `instrument-waitlist` in core, its table and its section of
 * the account export go together, once those builds are no longer in use.
 */
export const instrumentWaitlistPaths = {
  "/me/instrument-waitlist": {
    get: {
      description: "The instruments the learner is waiting to learn to play, oldest first.",
      operationId: "listInstrumentWaitlist",
      responses: {
        "200": jsonResponse(instrumentWaitlistResponseSchema, "The learner's waitlist"),
        "401": unauthorizedResponse,
      },
      summary: "List the instrument waitlist",
    },
    post: {
      description:
        "Adds an instrument to the learner's waitlist, usually the `instrument` a goal understanding returned. Joining again with the same instrument, however it's written, returns the existing entry. Guests need an account first, since the waitlist is how learners hear when lessons are ready.",
      operationId: "joinInstrumentWaitlist",
      requestBody: jsonBody(instrumentWaitlistJoinSchema),
      responses: {
        "200": jsonResponse(
          instrumentWaitlistEntryResponseSchema,
          "The learner's entry for this instrument",
        ),
        ...authenticatedErrors,
        "403": errorResponse(
          `Guests need an account. Error code: ${accessErrorCodes.accountRequired}.`,
        ),
      },
      summary: "Join the instrument waitlist",
    },
  },
  "/me/instrument-waitlist/{entryId}": {
    delete: {
      description: "Takes one instrument off the learner's waitlist.",
      operationId: "leaveInstrumentWaitlist",
      requestParams: { path: instrumentWaitlistEntryPathParamsSchema },
      responses: {
        "204": { description: "Left the waitlist for this instrument" },
        ...authenticatedResourceErrors,
      },
      summary: "Leave the instrument waitlist",
    },
  },
};
