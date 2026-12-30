import { pageImportInputSchema } from "@zoonk/core/people/import/contract";
import { pagePictureInputSchema } from "@zoonk/core/people/pictures/contract";
import { ownPageChangeSchema } from "@zoonk/core/people/profile/contract";
import {
  workEmailCodeSchema,
  workEmailInputSchema,
  workEmailProofInputSchema,
} from "@zoonk/core/people/proof/contract";
import { pagePublicationInputSchema } from "@zoonk/core/people/publish/contract";
import { reviewRequestInputSchema } from "@zoonk/core/people/safety/contract";
import { ownPageErrorCodes as codes } from "../../people/own-page-error-codes";
import { pageRowPathParamsSchema, startedGenerationSchema } from "../schemas/people";
import {
  acceptedResponse,
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  smallAiHelpRefusalResponses,
} from "../schemas/responses";

const changed = jsonResponse(ownPageChangeSchema, "What it changed, and the page after it");

const accountNeeded = `\`${codes.accountNeeded}\`: a guest has no page until they create an account`;

const writeErrors = {
  ...authenticatedResourceErrors,
  "403": errorResponse(accountNeeded),
} as const;

const pictureErrors = {
  ...writeErrors,
  ...smallAiHelpRefusalResponses,
  "403": errorResponse(accountNeeded),
  "422": errorResponse(
    `\`${codes.pictureRefused}\`: it can't be on a public page. \`${codes.pictureUnreadable}\`: it isn't a JPEG, PNG or WebP. Nothing is saved`,
  ),
};

const afterUpload =
  "The file is uploaded first with `POST /uploads/tokens` and `purpose` set to `page`.";

/** What puts one's own page in front of others, and what proves it. */
export const ownPagePublicationPaths = {
  "/me/page/imports": {
    post: {
      description: `Reads a CV and adds what's new in it to the person's own page. ${afterUpload} It's deleted once read, and nothing of it is kept but the rows. Rows that are there never change, and on a public page the new ones are added hidden. \`cvGenerationId\` on the page names the run until it ends. A second CV sent while one is read answers with the run that's going. The run's stream sends \`openCv\`, \`findWork\`, \`fillPage\` and \`cvReady\`, or \`workflowError\` with \`contentValidationFailed\` for a file it read to the end and found nothing to add from. Any other reason means the file couldn't be read.`,
      operationId: "importPageCv",
      requestBody: jsonBody(pageImportInputSchema),
      responses: {
        "202": acceptedResponse(startedGenerationSchema, "The run reading it"),
        ...writeErrors,
        ...smallAiHelpRefusalResponses,
        "403": errorResponse(accountNeeded),
      },
      summary: "Fill one's own page from a CV",
    },
  },
  "/me/page/photo": {
    delete: {
      description: "Takes the account's picture off everywhere and deletes it.",
      operationId: "removePagePhoto",
      responses: { "200": changed, ...writeErrors },
      summary: "Remove one's own photo",
    },
    put: {
      description: `Makes an uploaded picture the account's own everywhere: upright, cropped to a square, without the camera's data. ${afterUpload} It shows on the page, except on one that's public already with its photo hidden, where it stays hidden.`,
      operationId: "savePagePhoto",
      requestBody: jsonBody(pagePictureInputSchema),
      responses: { "200": changed, ...pictureErrors },
      summary: "Change one's own photo",
    },
  },
  "/me/page/projects/{rowId}/picture": {
    delete: {
      description: "Takes a project's picture off and deletes it.",
      operationId: "removePageProjectPicture",
      requestParams: { path: pageRowPathParamsSchema },
      responses: { "200": changed, ...writeErrors },
      summary: "Remove a project's picture",
    },
    put: {
      description: `Gives a project an uploaded picture. ${afterUpload}`,
      operationId: "savePageProjectPicture",
      requestBody: jsonBody(pagePictureInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: { "200": changed, ...pictureErrors },
      summary: "Change a project's picture",
    },
  },
  "/me/page/publication": {
    delete: {
      description: "Makes the page private again, everywhere it was shown. All of it stays.",
      operationId: "unpublishOwnPage",
      responses: { "200": changed, ...authenticatedErrors, "403": errorResponse(accountNeeded) },
      summary: "Unpublish one's own page",
    },
    put: {
      description:
        "Lets others read what the page shows, once its words pass a check, and with them the photo from the person's Google account when that's the one they have. One that doesn't pass is left off. The first publish needs the year of birth, and the month too from someone who turns 18 this year. Only the day it makes them surely an adult is kept, and the first answer stands.",
      operationId: "publishOwnPage",
      requestBody: jsonBody(pagePublicationInputSchema),
      responses: {
        "200": changed,
        ...authenticatedErrors,
        ...smallAiHelpRefusalResponses,
        "403": errorResponse(
          `${accountNeeded}. \`${codes.tooYoung}\`: \`details.adultOn\` is the first day they can publish`,
        ),
        "409": errorResponse(`\`${codes.pageRemoved}\`: Zoonk took the page down`),
        "422": errorResponse(
          `\`${codes.birthYearNeeded}\`, \`${codes.birthMonthNeeded}\` or \`${codes.usernameNeeded}\`: what's still missing. \`${codes.wordsRefused}\`: \`details.ids\` names the things whose words can't be on a public page, or \`name\`, \`username\`, \`line\`, \`place\` or \`contact\`, and \`details.texts\` has the words`,
        ),
      },
      summary: "Publish one's own page",
    },
  },
  "/me/page/review-requests": {
    post: {
      description: "Asks Zoonk to look again at a page it took down. Safe to repeat.",
      operationId: "requestPageReview",
      requestBody: jsonBody(reviewRequestInputSchema),
      responses: { "204": { description: "Asked" }, ...writeErrors },
      summary: "Ask for a review of one's own page",
    },
  },
  "/me/page/roles/{rowId}/work-email": {
    put: {
      description:
        "Proves a job with the code sent to a work email. It stands for every job the person has at that company, whose name and logo others then see on them.",
      operationId: "provePageRole",
      requestBody: jsonBody(workEmailProofInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: {
        "200": changed,
        ...writeErrors,
        "410": errorResponse(
          `\`${codes.codeExpired}\`: it's over ten minutes old, was used, or was typed wrong too often`,
        ),
        "422": errorResponse(`\`${codes.codeWrong}\`: not the code that was sent`),
      },
      summary: "Prove a job with a work email",
    },
  },
  "/me/page/roles/{rowId}/work-email-codes": {
    post: {
      description:
        "Emails a code to the person's address at the job's company. Only for a job whose `companyDomain` is set.",
      operationId: "createWorkEmailCode",
      requestBody: jsonBody(workEmailInputSchema),
      requestParams: { path: pageRowPathParamsSchema },
      responses: {
        "201": jsonResponse(workEmailCodeSchema, "The code was sent"),
        ...writeErrors,
        "422": errorResponse(
          `\`${codes.notWorkEmail}\`: not a person's own address at \`companyDomain\``,
        ),
        "429": errorResponse(`\`${codes.tooManyCodes}\`: too many codes were sent today`),
      },
      summary: "Send a code to a work email",
    },
  },
};
