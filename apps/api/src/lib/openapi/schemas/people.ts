import { followedPersonSchema } from "@zoonk/core/people/following/contract";
import { personSummarySchema } from "@zoonk/core/people/public/contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { paginationSchema } from "./common";
import { brandPathParamsSchema } from "./paths";

const MAX_QUERY_LENGTH = 200;
const MAX_FOUND = 50;
const DEFAULT_FOUND = 10;

export const pageRowPathParamsSchema = z
  .object({ rowId: uuidSchema().meta({ description: "The thing's id on the page" }) })
  .meta({ id: "PageRowPathParams" });

export const personPathParamsSchema = z
  .object({ username: z.string().min(1).meta({ description: "Without its `@`" }) })
  .meta({ id: "PersonPathParams" });

export const personProjectPathParamsSchema = personPathParamsSchema
  .extend({ projectId: uuidSchema() })
  .meta({ id: "PersonProjectPathParams" });

export const personSkillPathParamsSchema = personPathParamsSchema
  .extend({ skillId: uuidSchema() })
  .meta({ id: "PersonSkillPathParams" });

export const productPeoplePathParamsSchema = brandPathParamsSchema
  .extend({
    productSlug: z.string().min(1).meta({ description: "The product's name in its address" }),
  })
  .meta({ id: "ProductPeoplePathParams" });

export const peoplePageQuerySchema = z
  .object({ cursor: z.string().optional().meta({ description: "Pagination cursor" }) })
  .strict()
  .meta({ id: "PeoplePageQuery" });

export const companyPeopleQuerySchema = peoplePageQuerySchema
  .extend({
    query: z
      .string()
      .max(MAX_QUERY_LENGTH)
      .optional()
      .meta({ description: "Words in a name, or in a job the company confirmed" }),
  })
  .meta({ id: "CompanyPeopleQuery" });

export const peopleSearchQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(MAX_FOUND).optional().default(DEFAULT_FOUND),
    query: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
  })
  .strict()
  .meta({ id: "PeopleSearchQuery" });

export const peopleSchema = z
  .object({ people: z.array(personSummarySchema) })
  .meta({ id: "People" });

export const peoplePageSchema = z
  .object({ data: z.array(personSummarySchema), pagination: paginationSchema })
  .meta({ id: "PeoplePage" });

export const followedPeopleSchema = z
  .object({ people: z.array(followedPersonSchema) })
  .meta({ id: "FollowedPeople" });

export const personFollowSchema = z.object({ following: z.boolean() }).meta({ id: "PersonFollow" });

export const personBlockSchema = z.object({ blocked: z.boolean() }).meta({ id: "PersonBlock" });

export const startedGenerationSchema = z
  .object({ generationId: z.string(), status: z.literal("generating") })
  .meta({ id: "StartedGeneration" });

export const personTieSchema = personFollowSchema
  .extend({ isOwn: z.boolean().meta({ description: "The page is the person's own" }) })
  .meta({ id: "PersonTie" });
