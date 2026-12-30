import { InterestVerb, ReportReason } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  beltSchema,
  interestShape,
  pageAddressSchema,
  personLinkShape,
  personSummarySchema,
  profilePlaceShape,
  profileRoleShape,
  projectShape,
  skillShape,
  skillWorkShape,
} from "../public/contract";

const isShown = z.boolean().meta({ description: "Whether others see it once the page is public" });

const ownRoleSchema = z
  .object({
    ...profileRoleShape,
    companyDomain: z
      .string()
      .nullable()
      .meta({
        description:
          "The domain a work email must be on to prove it. Null when its company hasn't proved one",
      }),
    isEmailProved: z.boolean().meta({ description: "A work email proved they work there" }),
    isFindingBrand: z
      .boolean()
      .meta({ description: "The company or school is still being looked up" }),
    isShown,
    organizationId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The company or school selected or found. A company that declined the job stays available for work email proof without a public link",
      }),
    placeName: z
      .string()
      .meta({ description: "The name they gave, even when the linked page uses a different one" }),
  })
  .meta({ id: "OwnRole" });

const ownPlaceSchema = z
  .object({
    ...profilePlaceShape,
    roles: z.array(ownRoleSchema).meta({ description: "The latest first" }),
  })
  .meta({ id: "OwnPlace" });

const ownProjectSchema = z
  .object({
    ...projectShape,
    about: z.string().nullable(),
    isShown,
    roleId: uuidSchema().nullable().meta({ description: "The job they made it at" }),
    skillIds: z.array(uuidSchema()),
    url: z.string().nullable(),
  })
  .meta({ id: "OwnProject" });

const ownSkillSchema = z
  .object({
    ...skillShape,
    ...skillWorkShape,
    isShown,
    isTestShown: z
      .boolean()
      .meta({ description: "Whether others see `test` too. Showing the skill shows it" }),
    isTyped: z
      .boolean()
      .meta({
        description:
          "They wrote its name. The others come from what they finished or passed here, and stay listed once removed",
      }),
    projectIds: z.array(uuidSchema()),
    roleIds: z.array(uuidSchema()),
  })
  .meta({ id: "OwnSkill" });

const ownInterestSchema = z
  .object({
    ...interestShape,
    isOnProductPage: z
      .boolean()
      .meta({ description: "Whether the product's own page names them too" }),
    isShown,
    productId: uuidSchema().nullable(),
  })
  .meta({ id: "OwnInterest" });

const ownLinkSchema = z
  .object({ ...personLinkShape, id: uuidSchema(), isShown })
  .meta({ id: "OwnLink" });

const OWN_SITE_STATES = ["ready", "needsPlus", "needsAnotherUsername"] as const;

export const ownPageSchema = z
  .object({
    addresses: z
      .object({
        page: pageAddressSchema,
        site: pageAddressSchema
          .nullable()
          .meta({ description: "Their own address. Null when their username can't be one" }),
        siteState: z
          .enum(OWN_SITE_STATES)
          .meta({ description: "`ready` once they subscribe, and it opens while they're public" }),
      })
      .nullable()
      .meta({ description: "Null until they choose a username", id: "OwnAddresses" }),
    adultOn: z.iso
      .date()
      .nullable()
      .meta({
        description:
          "From when they may publish, once `ageNeeded` is null. Neither the year nor the month they gave is kept",
      }),
    ageNeeded: z
      .enum(["birthMonth", "birthYear"])
      .nullable()
      .meta({
        description:
          "What publishing still asks to know they're an adult: their year, or the month of the year they already gave. Null once it's settled",
      }),
    belt: beltSchema.nullable().meta({ description: "Null until they've learned something" }),
    contact: z.string().nullable().meta({ description: "An email address or an https address" }),
    cvGenerationId: z
      .string()
      .nullable()
      .meta({ description: "The generation that's reading their CV. Null when none is" }),
    experience: z
      .array(ownPlaceSchema)
      .meta({ description: "The latest first. A place they came back to is there again" }),
    interests: z.array(ownInterestSchema),
    isReviewAsked: z
      .boolean()
      .meta({ description: "Zoonk has their request to look again at the page it took down" }),
    isSearchable: z.boolean(),
    line: z.string().nullable(),
    links: z.array(ownLinkSchema),
    name: z.string(),
    now: personSummarySchema.shape.now,
    photoState: z
      .enum(["hidden", "shown", "needsUpload"])
      .meta({
        description:
          "`needsUpload` when they have none. One from their Google account counts as theirs. On a public page others see it within moments, once it's checked as an upload is, and it turns `hidden` when it can't be public",
      }),
    photoUrl: z
      .string()
      .nullable()
      .meta({ description: "Their account's picture, whether or not others see it" }),
    place: z.string().nullable(),
    projects: z.array(ownProjectSchema),
    removedReason: z
      .enum(ReportReason)
      .nullable()
      .meta({ description: "Why Zoonk took it down, when `state` is `removed`" }),
    showsBelt: z.boolean(),
    showsPlace: z
      .boolean()
      .meta({ description: "Whether others see `place`. It's here for its owner either way" }),
    skills: z
      .array(ownSkillSchema)
      .meta({ description: "In their order, then what they learned here and never chose to show" }),
    state: z.enum(["private", "public", "removed"]),
    username: z.string().nullable(),
  })
  .meta({ description: "Everything on one's own page, shown or not", id: "OwnPage" });

export type OwnPage = z.infer<typeof ownPageSchema>;

export const ownPageChangeSchema = z
  .object({
    changed: z.boolean().meta({ description: "False when it already was that way" }),
    id: uuidSchema()
      .nullable()
      .meta({
        description:
          "What it changed. Adding something that's there already answers with the one that is",
      }),
    page: ownPageSchema.meta({ description: "The whole page after it" }),
  })
  .meta({ id: "OwnPageChange" });

export type OwnPageChange = z.infer<typeof ownPageChangeSchema>;

export const interestSuggestionsSchema = z
  .object({
    suggestions: z
      .array(
        z
          .object({
            isOnPage: z
              .boolean()
              .meta({ description: "Their page has the same words already, shown or not" }),
            title: z.string(),
            verb: z.enum(InterestVerb),
          })
          .meta({ id: "InterestSuggestion" }),
      )
      .meta({ description: "The latest they told first. Empty when memory is off" }),
  })
  .meta({
    description:
      "What someone told Zoonk about themselves that could go on their page, for them alone. Adding one copies its words",
    id: "InterestSuggestions",
  });

export type InterestSuggestions = z.infer<typeof interestSuggestionsSchema>;
