import {
  publicPersonSchema,
  publicProjectSchema,
  publicSkillSchema,
} from "@zoonk/core/people/public/contract";
import { brandOpeningPathParamsSchema } from "../schemas/brands";
import { brandPathParamsSchema } from "../schemas/paths";
import {
  companyPeopleQuerySchema,
  followedPeopleSchema,
  peoplePageQuerySchema,
  peoplePageSchema,
  peopleSchema,
  peopleSearchQuerySchema,
  personFollowSchema,
  personPathParamsSchema,
  personProjectPathParamsSchema,
  personSkillPathParamsSchema,
  personTieSchema,
  productPeoplePathParamsSchema,
} from "../schemas/people";
import {
  authenticatedResourceErrors,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { PUBLIC_SECURITY } from "../security";

const publicErrors = { "400": validationErrorResponse, "404": notFoundResponse } as const;

export const peoplePaths = {
  "/brands/{brandSlug}/openings/{openingSlug}/people": {
    get: {
      description:
        "People the company confirmed in a job with this one's title, who show it on their page.",
      operationId: "listOpeningPeople",
      requestParams: { path: brandOpeningPathParamsSchema },
      responses: {
        "200": jsonResponse(peopleSchema, "The people, by name"),
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List people who do a job",
    },
  },
  "/brands/{brandSlug}/people": {
    get: {
      description:
        "People who work at a company now, proved it and show it on their page. `now` is what they do there, once the company's team confirmed it.",
      operationId: "listCompanyPeople",
      requestParams: { path: brandPathParamsSchema, query: companyPeopleQuerySchema },
      responses: {
        "200": jsonResponse(peoplePageSchema, "A page of people, by name"),
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List a company's people",
    },
  },
  "/brands/{brandSlug}/products/{productSlug}/people": {
    get: {
      description: "People who use a product and chose to be named on its page.",
      operationId: "listProductPeople",
      requestParams: { path: productPeoplePathParamsSchema, query: peoplePageQuerySchema },
      responses: {
        "200": jsonResponse(peoplePageSchema, "A page of people, by name"),
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List people who use a product",
    },
  },
  "/me/people": {
    get: {
      description: "The people someone follows, the newest news first.",
      operationId: "listFollowedPeople",
      responses: {
        "200": jsonResponse(followedPeopleSchema, "The people they follow"),
        "401": unauthorizedResponse,
      },
      summary: "List the people someone follows",
    },
  },
  "/people": {
    get: {
      description: "Finds people with a public page by name, or by the start of their username.",
      operationId: "searchPeople",
      requestParams: { query: peopleSearchQuerySchema },
      responses: {
        "200": jsonResponse(peopleSchema, "The people found, by name"),
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Search people",
    },
  },
  "/people/{username}": {
    get: {
      description:
        "Somebody's public page, with only what they show. A private page, a removed one and a name nobody has are all not found.",
      operationId: "getPerson",
      requestParams: { path: personPathParamsSchema },
      responses: { "200": jsonResponse(publicPersonSchema, "The page"), ...publicErrors },
      security: PUBLIC_SECURITY,
      summary: "Get somebody's page",
    },
  },
  "/people/{username}/follow": {
    delete: {
      description: "Stops following somebody. Safe to repeat.",
      operationId: "unfollowPerson",
      requestParams: { path: personPathParamsSchema },
      responses: {
        "200": jsonResponse(personFollowSchema, "Not followed"),
        ...authenticatedResourceErrors,
      },
      summary: "Unfollow somebody",
    },
    get: {
      description: "Whether the person follows somebody, or the page is their own.",
      operationId: "getPersonFollow",
      requestParams: { path: personPathParamsSchema },
      responses: {
        "200": jsonResponse(personTieSchema, "What they are to each other"),
        ...authenticatedResourceErrors,
      },
      summary: "Get whether somebody is followed",
    },
    put: {
      description: "Follows somebody. They aren't told, and don't see who follows them.",
      operationId: "followPerson",
      requestParams: { path: personPathParamsSchema },
      responses: {
        "200": jsonResponse(personFollowSchema, "Followed"),
        ...authenticatedResourceErrors,
      },
      summary: "Follow somebody",
    },
  },
  "/people/{username}/news-views": {
    post: {
      description: "Records that the person opened what's new from somebody they follow.",
      operationId: "createPersonNewsView",
      requestParams: { path: personPathParamsSchema },
      responses: { "204": { description: "Recorded" }, ...authenticatedResourceErrors },
      summary: "Mark somebody's news as opened",
    },
  },
  "/people/{username}/projects/{projectId}": {
    get: {
      description: "One project somebody shows on their public page.",
      operationId: "getPersonProject",
      requestParams: { path: personProjectPathParamsSchema },
      responses: { "200": jsonResponse(publicProjectSchema, "The project"), ...publicErrors },
      security: PUBLIC_SECURITY,
      summary: "Get somebody's project",
    },
  },
  "/people/{username}/skills/{skillId}": {
    get: {
      description: "One skill somebody shows on their public page, and where they used it.",
      operationId: "getPersonSkill",
      requestParams: { path: personSkillPathParamsSchema },
      responses: { "200": jsonResponse(publicSkillSchema, "The skill"), ...publicErrors },
      security: PUBLIC_SECURITY,
      summary: "Get somebody's skill",
    },
  },
};
