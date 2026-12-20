import {
  mockAnswerInputSchema,
  mockPlayInputSchema,
} from "@zoonk/core/exams/mocks/mock-answer-contract";
import { mockTimeZoneInputSchema } from "@zoonk/core/exams/mocks/mock-contract";
import { speakingSectionViewSchema } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { contentWritingResponse } from "../schemas/content-writing";
import { mockStepResponseSchema } from "../schemas/mock-exam";
import { mockPlayResponseSchema } from "../schemas/mock-parts";
import { mockPathParamsSchema, mockSectionPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";

export const mockSittingPaths = {
  "/mocks/{blockId}/answers": {
    put: {
      description:
        "Saves a draft answer in the running section, like marking an answer sheet: a pick (an essay's text so far, `{ text }`, for a full mock's written part) or null for blank, whether it's flagged to come back to (which also marks it unsure, for calibration) and the time spent. Nothing is graded until the mock ends. A section whose time ran out takes no more answers. A forward-only section (`sections[].navigation.forwardOnly`) keeps the answer of a question left behind (its time and flag still save), but for the changes its end review allows (`current.changesLeft`).",
      operationId: "saveMockAnswer",
      requestBody: jsonBody(mockAnswerInputSchema),
      requestParams: { path: mockPathParamsSchema },
      responses: {
        "204": { description: "Saved" },
        ...authenticatedResourceErrors,
        "409": errorResponse(
          "The mock isn't running, the time ran out, a forward-only section keeps that answer (MOCK_ANSWER_LOCKED), or a newer edit is already saved (MOCK_ANSWER_STALE)",
        ),
        "422": errorResponse("Not in the running section"),
      },
      summary: "Save a mock answer",
    },
  },
  "/mocks/{blockId}/break-ends": {
    post: {
      description:
        "Ends the break between two sections now (`breakUntil` on GET /mocks/{blockId}), like walking back into the room early: the next section's clock starts. Once the break runs out, the clock starts on its own.",
      operationId: "endMockBreak",
      requestParams: { path: mockPathParamsSchema },
      responses: {
        "204": { description: "The next section's clock started" },
        ...authenticatedResourceErrors,
        "409": errorResponse("The mock isn't on a break"),
      },
      summary: "End a mock's break",
    },
  },
  "/mocks/{blockId}/plays": {
    post: {
      description:
        "Counts a play of one of the running listening section's recordings as it starts (`current.kind` `listening`; the question's `set.id`). The exam plays each recording a set number of times (`set.listening.plays`) and gives none back, so the count lives on the mock: GET /mocks/{blockId} returns it in `current.plays`, the same in any tab or device. A play past the limit is refused (MOCK_PLAYS_USED): stop the recording.",
      operationId: "recordMockPlay",
      requestBody: jsonBody(mockPlayInputSchema),
      requestParams: { path: mockPathParamsSchema },
      responses: {
        "200": jsonResponse(mockPlayResponseSchema, "The play counted"),
        ...authenticatedResourceErrors,
        "409": errorResponse(
          "The recording has no plays left (MOCK_PLAYS_USED), or the section isn't running",
        ),
        "422": errorResponse("Not a recording of the running listening section"),
      },
      summary: "Count a mock recording's play",
    },
  },
  "/mocks/{blockId}/sections/{section}/submissions": {
    post: {
      description:
        "Hands in the running section, by the learner or when its time runs out: the next section's clock starts (an adaptive exam's next module is picked from how the last one went), and handing in the last section ends and grades the mock. It answers with the mock as the step left it; what a finished mock earned is recorded in the background (`settling`).",
      operationId: "submitMockSection",
      requestBody: jsonBody(mockTimeZoneInputSchema),
      requestParams: { path: mockSectionPathParamsSchema },
      responses: {
        "200": jsonResponse(
          mockStepResponseSchema,
          "The next section started, the mock finished, or it expired (its time ran out while the learner was away)",
        ),
        ...authenticatedResourceErrors,
        "409": errorResponse("Not the running section"),
      },
      summary: "Hand in a mock section",
    },
  },
  "/mocks/{blockId}/speaking": {
    post: {
      description:
        "Starts the running mock's speaking section (`current.kind` `speaking`) once the learner reaches it: the exam's speaking paper, each task a live call to open in turn (`tasks[].conversationId`: GET /language-conversations/{conversationId}, then POST its connections). The server writes the paper while the learner sits the sections before it; one not written yet answers 202 with the run writing it: follow it, then send this again. The paper is kept on the mock, also as `speaking` on GET /mocks/{blockId} once the learner reaches the section. Hand the section in as any other once its calls are done.",
      operationId: "startMockSpeaking",
      requestParams: { path: mockPathParamsSchema },
      responses: {
        "200": jsonResponse(speakingSectionViewSchema, "The mock's speaking paper"),
        "202": contentWritingResponse("A run is writing the paper"),
        ...authenticatedResourceErrors,
        "402": errorResponse("Mock exams come with Plus"),
        "409": errorResponse("The mock isn't running its speaking section (MOCK_NOT_SPEAKING)"),
        "503": errorResponse("Calls are paused (CALLS_PAUSED); no task cards are written."),
      },
      summary: "Start a mock's speaking section",
    },
  },
};
