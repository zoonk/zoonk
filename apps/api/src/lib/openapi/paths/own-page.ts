import { ownDomainSchema } from "@zoonk/core/people/addresses/own-domain-contract";
import { pageMissionResponseSchema } from "@zoonk/core/people/mission/contract";
import {
  interestSuggestionsSchema,
  ownPageChangeSchema,
  ownPageSchema,
} from "@zoonk/core/people/profile/contract";
import {
  interestInputSchema,
  linkInputSchema,
  newInterestSchema,
  newLinkSchema,
  newProjectSchema,
  newRoleSchema,
  newSkillSchema,
  pageDetailsInputSchema,
  pageOrderInputSchema,
  pageVisibilityInputSchema,
  projectInputSchema,
  roleInputSchema,
  skillInputSchema,
} from "@zoonk/core/people/profile/inputs";
import { ownShareSchema } from "@zoonk/core/people/share/contract";
import { ownPageErrorCodes } from "../../people/own-page-error-codes";
import { pageRowPathParamsSchema } from "../schemas/people";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  smallAiHelpRefusalResponses,
  unauthorizedResponse,
} from "../schemas/responses";

const accountNeeded = `\`${ownPageErrorCodes.accountNeeded}\`: a guest has no page until they create an account`;

const readErrors = { "401": unauthorizedResponse, "403": errorResponse(accountNeeded) } as const;

const refusedWords = `\`${ownPageErrorCodes.wordsRefused}\`: words others would see can't be on a public page. \`details.ids\` names the things they're in, or \`line\`, \`place\` or \`contact\`, and \`details.texts\` has the words as they were sent. Nothing is saved`;

const writeResponses = {
  "200": jsonResponse(ownPageChangeSchema, "What it changed, and the page after it"),
  ...authenticatedResourceErrors,
  ...smallAiHelpRefusalResponses,
  "403": errorResponse(accountNeeded),
  "409": errorResponse(`\`${ownPageErrorCodes.pageFull}\`: the page holds no more of these`),
  "422": errorResponse(refusedWords),
};

export const ownPagePaths = {
  "/me/page": {
    get: {
      description:
        "Everything on the person's own page, shown or not, with what they learned here and never chose to show. Only they read it.",
      operationId: "getOwnPage",
      responses: { "200": jsonResponse(ownPageSchema, "One's own page"), ...readErrors },
      summary: "Get one's own page",
    },
    patch: {
      description:
        "Changes the words and switches at the top of the page. Turning on a photo from the person's Google account, on a page that's public already, copies and checks it as `PUT /me/page/photo` does.",
      operationId: "updateOwnPage",
      requestBody: jsonBody(pageDetailsInputSchema),
      responses: {
        ...writeResponses,
        "422": errorResponse(
          `${refusedWords}. \`${ownPageErrorCodes.pictureRefused}\`: the photo can't be on a public page. \`${ownPageErrorCodes.pictureUnreadable}\`: Google no longer has it`,
        ),
      },
      summary: "Change the top of one's own page",
    },
  },
  "/me/page/domain": {
    get: {
      description:
        "A domain of the person's own that opens their page, which a subscription includes. Connecting one takes changes to its DNS records, so it's done on the web.",
      operationId: "getOwnDomain",
      responses: { "200": jsonResponse(ownDomainSchema, "Their domain"), ...readErrors },
      summary: "Get the person's own domain",
    },
  },
  "/me/page/interest-suggestions": {
    get: {
      description:
        "What the person told Zoonk that could go on their page, in their own words. Nothing sensitive or still being checked is here, and nothing at all with memory off.",
      operationId: "listInterestSuggestions",
      responses: {
        "200": jsonResponse(interestSuggestionsSchema, "What could be added"),
        ...readErrors,
      },
      summary: "List interests from what the person told Zoonk",
    },
  },
  "/me/page/interests": {
    post: {
      description: "Adds an interest to one's own page, shown, at the end.",
      operationId: "addPageInterest",
      requestBody: jsonBody(newInterestSchema),
      responses: writeResponses,
      summary: "Add an interest to one's own page",
    },
  },
  "/me/page/interests/{rowId}": {
    delete: {
      description: "Takes it off. What they told Zoonk stays as it was.",
      operationId: "removePageInterest",
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Remove an interest from one's own page",
    },
    put: {
      description: "Saves its words. A new product takes them off the last one's page.",
      operationId: "savePageInterest",
      requestBody: jsonBody(interestInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Change an interest on one's own page",
    },
  },
  "/me/page/links": {
    post: {
      description: "Adds a link to one's own page, shown, at the end.",
      operationId: "addPageLink",
      requestBody: jsonBody(newLinkSchema),
      responses: writeResponses,
      summary: "Add a link to one's own page",
    },
  },
  "/me/page/links/{rowId}": {
    delete: {
      description: "Takes it off.",
      operationId: "removePageLink",
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Remove a link from one's own page",
    },
    put: {
      description: "Saves its address.",
      operationId: "savePageLink",
      requestBody: jsonBody(linkInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Change a link on one's own page",
    },
  },
  "/me/page/mission": {
    get: {
      description:
        "What's left to fill on one's own page, for someone without a study goal. With one, Learn's `pageMission` says the same.",
      operationId: "getPageMission",
      responses: { "200": jsonResponse(pageMissionResponseSchema, "What's left"), ...readErrors },
      summary: "Get what's left to fill on one's own page",
    },
  },
  "/me/page/mission/skips": {
    post: {
      description:
        "Stops offering to fill one's own page, for good: Learn's `pageMission` is null from then on. The page stays as it is. Safe to repeat.",
      operationId: "skipPageMission",
      responses: { "204": { description: "Skipped" }, ...readErrors },
      summary: "Skip filling one's own page",
    },
  },
  "/me/page/order": {
    put: {
      description:
        "Orders one part of the page. Jobs and schools have no order of their own: their dates give it.",
      operationId: "orderPageRows",
      requestBody: jsonBody(pageOrderInputSchema),
      responses: writeResponses,
      summary: "Order one's own page",
    },
  },
  "/me/page/projects": {
    post: {
      description: "Adds a project to one's own page, shown, at the end.",
      operationId: "addPageProject",
      requestBody: jsonBody(newProjectSchema),
      responses: writeResponses,
      summary: "Add a project to one's own page",
    },
  },
  "/me/page/projects/{rowId}": {
    delete: {
      description: "Takes it off, and out of the skills it showed.",
      operationId: "removePageProject",
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Remove a project from one's own page",
    },
    put: {
      description: "Saves the whole project but its picture and its switch.",
      operationId: "savePageProject",
      requestBody: jsonBody(projectInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Change a project on one's own page",
    },
  },
  "/me/page/roles": {
    post: {
      description: "Adds a job or a school to one's own page, shown, at the end.",
      operationId: "addPageRole",
      requestBody: jsonBody(newRoleSchema),
      responses: writeResponses,
      summary: "Add a job or a school to one's own page",
    },
  },
  "/me/page/roles/{rowId}": {
    delete: {
      description: "Takes it off. The projects made there stay.",
      operationId: "removePageRole",
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Remove a job or a school from one's own page",
    },
    put: {
      description: "Saves the whole job but its switch.",
      operationId: "savePageRole",
      requestBody: jsonBody(roleInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Change a job or a school on one's own page",
    },
  },
  "/me/page/share": {
    get: {
      description:
        "The address to hand someone and its QR code. Not found while the page isn't public.",
      operationId: "getOwnShare",
      responses: {
        "200": jsonResponse(ownShareSchema, "The address and its code"),
        ...readErrors,
        "404": notFoundResponse,
      },
      summary: "Get the address of one's own page to share",
    },
  },
  "/me/page/skills": {
    post: {
      description: "Adds a skill to one's own page, shown, at the end.",
      operationId: "addPageSkill",
      requestBody: jsonBody(newSkillSchema),
      responses: writeResponses,
      summary: "Add a skill to one's own page",
    },
  },
  "/me/page/skills/{rowId}": {
    delete: {
      description:
        "Takes off one they typed. One they learned here stays listed on their own page, off.",
      operationId: "removePageSkill",
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Remove a skill from one's own page",
    },
    put: {
      description: "Saves where a skill shows, and the name of one they typed.",
      operationId: "savePageSkill",
      requestBody: jsonBody(skillInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: writeResponses,
      summary: "Change a skill on one's own page",
    },
  },
  "/me/page/visibility": {
    put: {
      description:
        "Shows one thing to others or hides it. Hiding takes effect at once. Showing a skill with a test passed here shows the test too.",
      operationId: "setPageVisibility",
      requestBody: jsonBody(pageVisibilityInputSchema),
      responses: writeResponses,
      summary: "Show or hide one thing on one's own page",
    },
  },
};
