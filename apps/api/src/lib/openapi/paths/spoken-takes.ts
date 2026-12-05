import {
  MAX_STORED_SPOKEN_TAKES,
  SPOKEN_TAKE_RETENTION_DAYS,
  spokenTakeDisputeSchema,
  spokenTakeRecordingSchema,
} from "@zoonk/core/spoken-takes/spoken-take-contract";
import {
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import {
  spokenTakePathParamsSchema,
  spokenTakeRecordingRequestSchema,
} from "../schemas/spoken-takes";
import { AUTHENTICATED_SECURITY } from "../security";

const common = { security: AUTHENTICATED_SECURITY, tags: ["Language"] };

export const spokenTakePaths = {
  "/spoken-takes/{takeId}/dispute": {
    post: {
      ...common,
      description:
        "The learner said a take right that was heard as wrong, in a lesson, a notebook replay or a pronunciation review. Takes the grade's `disputeId`. A disputed take never counts: no answer, notebook mistake, word to practice, language evidence or lower score comes from it. A due pronunciation review moves to the start of the learner's next local day and keeps its stage and last reviewed time. Help used to grade it stays used. A take counts when the learner moves on without disputing it, and a dispute that arrives after that answers `counted` and changes nothing. Repeating it answers the same. `404` for a take that isn't the learner's, was heard as right, or no longer exists.",
      operationId: "disputeSpokenTake",
      requestParams: { path: spokenTakePathParamsSchema },
      responses: {
        "200": jsonResponse(spokenTakeDisputeSchema, "Whether the take counts"),
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      summary: "Dispute a spoken take",
    },
  },
  "/spoken-takes/{takeId}/recording": {
    post: {
      ...common,
      description: `The learner agreed to send a disputed take's recording so our team can listen to it and improve how speech is checked. Only the bytes that were graded are kept, in private storage, for ${SPOKEN_TAKE_RETENTION_DAYS} days after the dispute or until the account is deleted, and never to train a model. At most ${MAX_STORED_SPOKEN_TAKES} recordings are kept per learner at once. Repeating it answers the same. \`INVALID_AUDIO\` for a file that isn't a recording or isn't the one graded. \`404\` for a take that isn't the learner's, isn't disputed or is no longer kept, as when it's deleted while its recording is sent.`,
      operationId: "shareSpokenTakeRecording",
      requestBody: {
        content: { "multipart/form-data": { schema: spokenTakeRecordingRequestSchema } },
        required: true,
      },
      requestParams: { path: spokenTakePathParamsSchema },
      responses: {
        "200": jsonResponse(spokenTakeRecordingSchema, "Whether the recording was kept"),
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      summary: "Send a disputed take's recording",
    },
  },
};
