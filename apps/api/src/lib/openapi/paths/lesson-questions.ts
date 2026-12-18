import {
  MAX_LESSON_QUESTION_THREAD_TURNS,
  buddyConversationsQuerySchema,
  buddyConversationsSchema,
} from "@zoonk/core/lesson-questions/contract";
import {
  teachingChangeAnswerSchema,
  teachingChangeDecisionInputSchema,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type z } from "zod";
import { languageConversationPathParamsSchema } from "../schemas/language";
import {
  createLessonQuestionRequestSchema,
  createdLessonQuestionResponseSchema,
  earlierQuestionsQuerySchema,
  earlierQuestionsResponseSchema,
  lessonQuestionAnswerStreamSchema,
  lessonQuestionResponseSchema,
  lessonQuestionThreadQuerySchema,
  lessonQuestionThreadResponseSchema,
} from "../schemas/lesson-questions";
import {
  chapterPathParamsSchema,
  goalBuddyConversationPathParamsSchema,
  goalPathParamsSchema,
  goalSubjectPathParamsSchema,
  itemPathParamsSchema,
  lessonPathParamsSchema,
  lessonQuestionPathParamsSchema,
  mockPathParamsSchema,
  teachingChangePathParamsSchema,
} from "../schemas/paths";
import {
  badRequestResponse,
  conflictResponse,
  forbiddenResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

function tutorQuestionPaths<TPath extends z.ZodObject>({
  about,
  context,
  operation,
  pathSchema,
  tag,
}: {
  about: string;
  context: string;
  operation: string;
  pathSchema: TPath;
  tag: string;
}) {
  return {
    get: {
      description: `The current learner's private questions about ${about}.`,
      operationId: `get${operation}QuestionThread`,
      requestParams: { path: pathSchema, query: lessonQuestionThreadQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: lessonQuestionThreadResponseSchema } },
          description: `Up to ${MAX_LESSON_QUESTION_THREAD_TURNS} questions ordered chronologically within the page; omitting the cursor returns the newest page, or null before the first question`,
        },
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: `Get the current learner's question thread about ${about}`,
      tags: [tag],
    },
    post: {
      description: `Asks the tutor about ${about}. ${context} The question counts against the learner's tutor allowance when it's asked, and its answer doesn't count again; a question the allowance refuses isn't saved (403 asks a guest to sign up, 402 a free learner to subscribe, 429 to slow down or come back after the limit resets, with \`SIGN_UP_REQUIRED\`, \`SLOW_DOWN\` or \`USAGE_LIMIT_REACHED\` and details), so the learner can send it again once the allowance is back. A first question about a lesson screen that someone already asked there doesn't count. Answer it with \`POST /v1/questions/{questionId}/answers\`.`,
      operationId: `create${operation}Question`,
      requestBody: {
        content: { "application/json": { schema: createLessonQuestionRequestSchema } },
        required: true,
      },
      requestParams: { path: pathSchema },
      responses: {
        "201": {
          content: { "application/json": { schema: createdLessonQuestionResponseSchema } },
          description: "Durable pending question, with the day's missions it completed",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "402": paymentRequiredResponse,
        "403": forbiddenResponse,
        "404": notFoundResponse,
        "409": conflictResponse,
        "422": unprocessableEntityResponse,
        "429": {
          ...tooManyRequestsResponse,
          description:
            "The tutor allowance asks the learner to slow down or come back after the limit resets",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: `Ask a question about ${about}`,
      tags: [tag],
    },
  };
}

const PLAN_QUESTION_CONTEXT =
  '`context` is `{ kind: "plan" }`: the buddy answers doubts about what the learner studies for the goal and questions about their plan ("Why am I studying this today?"), seeing the plan\'s status, current stage, today\'s items with the reason each one is there, what comes next, how the learner shaped the plan, their latest open mistakes and the outline of the course the plan is built from. When the learner asks to change the plan ("1 hour a day", "no studying on Saturdays", "the exam moved"), the answer proposes the change: the question\'s `planChange` holds it with its effect, waiting for `POST /v1/goals/{goalId}/plan/changes/{changeId}` (applied or declined); nothing changes before that. Only the latest proposal of the conversation waits: an earlier one still unanswered is declined. While the plan is still being written, the buddy answers doubts and says the plan is not ready for changes yet.';

export const lessonQuestionPaths = {
  "/chapters/{chapterId}/questions": tutorQuestionPaths({
    about: "a Library chapter",
    context:
      '`context` is `{ kind: "chapter" }`: the tutor sees the chapter\'s objectives and its lessons, with the ones the learner finished.',
    operation: "Chapter",
    pathSchema: chapterPathParamsSchema,
    tag: "Chapters",
  }),
  "/goals/{goalId}/buddy/conversations": {
    get: {
      description:
        "The learner's Buddy conversations for the goal, most recently asked in first, up to 30 per page. Each title is the conversation's first question with whitespace collapsed. The current id is the most recent conversation if its last question was asked on the goal's local date today, or null.",
      operationId: "listBuddyConversations",
      requestParams: { path: goalPathParamsSchema, query: buddyConversationsQuerySchema },
      responses: {
        "200": {
          content: {
            "application/json": {
              schema: buddyConversationsSchema.meta({ id: "BuddyConversations" }),
            },
          },
          description: "A page of Buddy conversations, with the current id and next-page cursor",
        },
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List Buddy conversations for a goal",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/buddy/conversations/{conversationId}": {
    delete: {
      description:
        "Permanently removes the learner's conversation, messages and offers. Progress, plan changes, memory, feedback and usage remain. An answer in progress returns 409. A deleted conversation ID cannot be reused.",
      operationId: "deleteBuddyConversation",
      requestParams: { path: goalBuddyConversationPathParamsSchema },
      responses: {
        "204": { description: "The conversation was deleted or had already been deleted" },
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": conflictResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Delete a Buddy conversation",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/buddy/conversations/{conversationId}/questions": tutorQuestionPaths({
    about: "a Buddy conversation for one of the learner's goals",
    context: `The first send creates a conversation at the supplied ID. ${PLAN_QUESTION_CONTEXT}`,
    operation: "BuddyConversation",
    pathSchema: goalBuddyConversationPathParamsSchema,
    tag: "Plans",
  }),
  "/goals/{goalId}/subjects/{subjectKey}/questions": tutorQuestionPaths({
    about: "a subject of one of the learner's goals (a subject of the exam's notice, or a module)",
    context:
      "`context` is `{ kind: \"subject\" }`: the buddy sees the subject as the syllabus shows it (its topics with their status, its chapters with their progress and next day, the lessons studied, skipped because known, and in all) beside the goal's plan, which it can propose changes to as in the plan's conversation. A key the goal's syllabus doesn't have is 404.",
    operation: "Subject",
    pathSchema: goalSubjectPathParamsSchema,
    tag: "Plans",
  }),
  "/items/{itemId}/questions": tutorQuestionPaths({
    about: "a question of the learner's study session or mistakes practice",
    context:
      "`context` is `{ kind: \"item\", answered, blockId? }`: the buddy sees the question as it was asked (with the numbers its session block served, `blockId`, absent in mistakes practice) beside the goal's plan. Before the check (`answered: false`) it never sees the answer and gives hints; after it (`answered: true`) it also sees the learner's latest answer to the question from their own record, the right one and why. Another owner's private item or a question on a mock or checkpoint the learner is still taking is 404. A block that isn't theirs or doesn't ask it is 422. Without a block, the learner must have their own recorded attempt at the item or a saved mistake on its skill; otherwise the context is 422.",
    operation: "Item",
    pathSchema: itemPathParamsSchema,
    tag: "Study sessions",
  }),
  "/language-conversations/{conversationId}/questions": tutorQuestionPaths({
    about: "one of the learner's finished calls",
    context:
      "`context` is `{ kind: \"call\" }`: the buddy sees the call's result as the learner sees it: its situation, character and goals, with what each goal asked for and the review's note on each one missed, the stars or the estimates, and the review's phrases, words and tips. The call's audio and transcript aren't kept, so it never sees them. With the call's own goal (never another one the learner has open), it also sees that goal's plan and can propose changes to it, as in the plan's conversation; a call whose goal was deleted is asked about alone. Each call is its own conversation. Only a completed call whose result the learner can read can be asked about: a call not made yet, a checkpoint without Plus or a task of a mock sitting still running is 404. A completed exam speaking task outside a mock stays readable without Plus.",
    operation: "LanguageConversation",
    pathSchema: languageConversationPathParamsSchema,
    tag: "Language",
  }),
  "/lessons/{lessonId}/questions": tutorQuestionPaths({
    about: "a Library lesson",
    context:
      "`context` is the whole lesson (`lesson`, with the step ids in the order the learner saw them), one screen (`step`) or an answer given on a screen (`answer`). When the learner taps one of the tutor's suggestions, send its `suggestion`: the server words the question itself, and a screen's first suggestion that someone already tapped there is answered with the shared answer. Anything the learner types is answered for them alone.",
    operation: "Lesson",
    pathSchema: lessonPathParamsSchema,
    tag: "Lessons",
  }),
  "/me/earlier-questions": {
    get: {
      description:
        "The learner's questions about lessons from an earlier version of their courses (before every course was rewritten), newest first, a page at a time (`nextCursor`), with the answers they got and the course and lesson titles they saw then. The lessons are gone, so these are read-only history with nothing to open. Empty for a learner who has none.",
      operationId: "listEarlierQuestions",
      requestParams: { query: earlierQuestionsQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: earlierQuestionsResponseSchema } },
          description: "A page of the learner's earlier questions, newest first",
        },
        "400": badRequestResponse,
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List the learner's questions from an earlier version of their courses",
      tags: ["Lessons"],
    },
  },
  "/mocks/{blockId}/questions": tutorQuestionPaths({
    about: "one of the learner's mock exams",
    context:
      '`context` is `{ kind: "mock" }`: the tutor sees the mock\'s result, areas and the questions missed with their skills. Only finished mocks can be asked about; a running mock is 404.',
    operation: "Mock",
    pathSchema: mockPathParamsSchema,
    tag: "Exams",
  }),
  "/questions/{questionId}": {
    get: {
      operationId: "getLessonQuestion",
      requestParams: { path: lessonQuestionPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: lessonQuestionResponseSchema } },
          description: "Current learner-owned lesson question",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a lesson question",
      tags: ["Lessons"],
    },
  },
  "/questions/{questionId}/answers": {
    post: {
      description:
        "Claims a pending or failed question and returns one grounded answer as an AI SDK UI message stream, whatever the question is about (a lesson, chapter, plan, mock or call). `lessonId` in the question routes is a Library lesson. A first question about a lesson screen that someone already asked there streams the saved shared answer right away, without counting against the allowance or reading memory. Otherwise the answer counts against the learner's tutor allowance once per question, so a question the allowance admitted when it was asked doesn't count again (403 asks a guest to sign up, 402 a free learner to subscribe, 429 to slow down or come back after the limit resets, with `SLOW_DOWN` or `USAGE_LIMIT_REACHED` and details), and reads the learner's memory. Its `finish` event comes once the answer is saved, so the answer is done and the learner can ask again; a `data-memory` part may follow with what the exchange changed in memory (each change's `action`, `fact` and `previous` with `id` and `statement`), which `POST /v1/me/memory/change-reversals` undoes. In a goal's conversation with the buddy, a `data-plan-change` part carries the plan change the answer proposed (a `PlanChange` waiting for the learner's OK) as soon as it's saved; the question's `planChange` holds it too. A `data-plan-changes-replaced` part follows it with the `ids` of earlier proposals it replaced because it changes the same thing (their status is now `replaced`). While the learner's goal has an open proposal to change who its lessons are written for (a `setAudience` change), the first answer in each thread after it carries that proposal in a `data-plan-change` part and in the question's `planChange`, shared answers included, unless the answer proposed a change of its own. When the learner asks to change how the goal's lessons teach (such as for visuals, do mathematical visuals), a `data-teaching-change` part carries the proposal (a `TeachingChange` waiting for the learner's Apply, answered with `POST /v1/teaching-changes/{changeId}/decisions`), and on a lesson screen a `data-figure` part carries that screen drawn again in the new form (a `TutorFigure`); a buddy answer can also carry a drawing of its own in a `data-figure` part. A figure starts `drawing`: read the question again with `GET /v1/questions/{questionId}` until it's `ready` (its `content` is an explored activity the lesson players draw) or `failed`, usually within a minute; the question's `figure` and `teachingChange` hold both. When the buddy only acted (a plan change or an app tool) and wrote nothing, the answer is a short confirmation of what it put under it. The streamed text is provisional: right before `finish`, a `data-saved-answer` part carries the answer as it was saved (`answer`), its links checked, and replaces it. Only that text and answers read back from the questions routes link anything: a buddy answer links only the in-app paths of the web app it was given (pages such as `/today` or `/plan`, `/session?block={id}` for one of today's blocks, `/challenge/{planItemId}`), and the lesson tutor's only web addresses. Links in the streamed text are unchecked.",
      operationId: "createLessonQuestionAnswer",
      requestParams: { path: lessonQuestionPathParamsSchema },
      responses: {
        "200": {
          content: { "text/event-stream": { schema: lessonQuestionAnswerStreamSchema } },
          description: "Lesson question answer streamed as AI SDK UI message events",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "402": paymentRequiredResponse,
        "403": forbiddenResponse,
        "404": notFoundResponse,
        "409": conflictResponse,
        "429": {
          ...tooManyRequestsResponse,
          description:
            "The tutor allowance asks the learner to slow down or come back after the limit resets",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Generate a lesson question answer",
      tags: ["Lessons"],
    },
  },
  "/teaching-changes/{changeId}/decisions": {
    post: {
      description:
        "Applies or undoes a change to how the goal's lessons teach that the buddy proposed. Apply keeps the learner's sentence (`text`) for the goal, which the goal's lesson settings then follow, and applies the question's plan change with it when `reach` has `plan` (only when `quote` is still current: otherwise nothing is applied and `planChange` comes back proposed with its new quote). Undo takes the sentence back; the plan change undoes on its own card. Answering a change already answered changes nothing. 409 while the screen's drawing is still being made (`canApply` false).",
      operationId: "decideTeachingChange",
      requestBody: {
        content: { "application/json": { schema: teachingChangeDecisionInputSchema } },
        required: true,
      },
      requestParams: { path: teachingChangePathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: teachingChangeAnswerSchema } },
          description: "The change as it stands after the answer",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": conflictResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Apply or undo a teaching change",
      tags: ["Lessons"],
    },
  },
};
