import { CourseLevel, InterestVerb, ProfileRoleKind } from "@zoonk/db/enums";
import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const LAST_MONTH = 12;

export const pageAddressSchema = z
  .object({
    label: z
      .string()
      .meta({ description: "The address as people read and type it, such as `zoonk.com/@lena`" }),
    url: z.string(),
  })
  .meta({ id: "PageAddress" });

export type PageAddress = z.infer<typeof pageAddressSchema>;

const profileBrandSchema = z
  .object({
    color: z.string().nullable().meta({ description: "The company's own color, as `#rrggbb`" }),
    logo: z.string().nullable(),
    name: z.string(),
    slug: z.string(),
  })
  .meta({
    description: "A company someone proved they worked at, by a work email or by its team",
    id: "ProfileBrand",
  });

export type ProfileBrand = z.infer<typeof profileBrandSchema>;

const headlineSchema = z
  .object({
    brand: profileBrandSchema.nullable().meta({ description: "Null until it's proved" }),
    placeName: z.string(),
    title: z.string(),
  })
  .meta({ description: "What someone does and where", id: "ProfileHeadline" });

export type ProfileHeadline = z.infer<typeof headlineSchema>;

export const personSummarySchema = z
  .object({
    line: z.string().nullable().meta({ description: "What they say about themselves" }),
    name: z.string(),
    now: headlineSchema
      .nullable()
      .meta({
        description:
          "What they do now. In a company's own list it's what they do there, and null until its team confirms it",
      }),
    photoUrl: z.string().nullable().meta({ description: "Null when they don't show one" }),
    username: z.string().meta({ description: "Their page is at `/@{username}`" }),
  })
  .meta({ id: "PersonSummary" });

export type PersonSummary = z.infer<typeof personSummarySchema>;

export const profileDateSchema = z
  .object({
    month: z
      .int()
      .min(1)
      .max(LAST_MONTH)
      .nullable()
      .default(null)
      .meta({ description: "Null when only the year is known" }),
    year: z.int(),
  })
  .meta({ id: "ProfileDate" });

export type ProfileDate = z.infer<typeof profileDateSchema>;

const projectPictureSchema = z
  .object({ id: uuidSchema(), imageUrl: z.string(), title: z.string() })
  .meta({ id: "ProjectPicture" });

export type ProjectPicture = z.infer<typeof projectPictureSchema>;

export const profileRoleShape = {
  ended: profileDateSchema
    .nullable()
    .meta({ description: "Null while it goes on, and when they didn't say" }),
  id: uuidSchema(),
  isConfirmed: z
    .boolean()
    .meta({ description: "The company's team confirmed this title and these dates" }),
  isCurrent: z.boolean(),
  line: z.string().nullable(),
  projects: z
    .array(projectPictureSchema)
    .meta({ description: "Up to three things they made there that have a picture" }),
  started: profileDateSchema.nullable(),
  title: z.string(),
};

export const profilePlaceShape = {
  brand: profileBrandSchema
    .nullable()
    .meta({ description: "Null for a school, and for a company nothing proved yet" }),
  kind: z.enum(ProfileRoleKind),
  name: z.string(),
};

const profileRoleSchema = z.object(profileRoleShape).meta({ id: "ProfileRole" });

const profilePlaceSchema = z
  .object({
    ...profilePlaceShape,
    roles: z.array(profileRoleSchema).meta({ description: "The latest first" }),
  })
  .meta({ description: "A company or a school, and what they did there", id: "ProfilePlace" });

export const projectShape = {
  id: uuidSchema(),
  imageUrl: z.string().nullable(),
  line: z.string().nullable(),
  title: z.string(),
};

const profileProjectSchema = z.object(projectShape).meta({ id: "ProfileProject" });

export type ProfileProject = z.infer<typeof profileProjectSchema>;

export const skillShape = {
  courseLevel: z
    .enum(CourseLevel)
    .nullable()
    .meta({ description: "The level of the course they finished or were tested on" }),
  id: uuidSchema(),
  lessons: z
    .object({
      count: z.int().min(0),
      finishedOn: z.iso.date().meta({ description: "The day they finished the last one" }),
    })
    .nullable()
    .meta({
      description:
        "The lessons they finished here. Null for a skill they typed or were only tested on",
      id: "SkillLessons",
    }),
  level: z.enum(CEFR_LEVELS).nullable().meta({ description: "For a language" }),
  name: z
    .string()
    .nullable()
    .meta({ description: "Null for a language, which is named from `targetLanguage`" }),
  targetLanguage: z.string().nullable(),
  test: z
    .object({
      questions: z
        .int()
        .nullable()
        .meta({ description: "How many it asked. Null when that isn't known" }),
      testedOn: z.iso.date(),
    })
    .nullable()
    .meta({
      description: "The test they passed here alone, with no help. Null when they show none",
      id: "SkillTestPassed",
    }),
};

export const skillWorkShape = {
  brands: z
    .array(profileBrandSchema)
    .meta({ description: "The proved companies whose jobs it shows in" }),
  pictures: z
    .array(projectPictureSchema)
    .meta({ description: "The projects it shows in that have a picture" }),
};

const profileSkillSchema = z
  .object({ ...skillShape, ...skillWorkShape })
  .meta({ id: "ProfileSkill" });

export type ProfileSkillRow = z.infer<typeof profileSkillSchema>;

export const interestShape = {
  id: uuidSchema(),
  line: z.string().nullable().meta({ description: "Such as who wrote the book" }),
  product: z
    .object({ brandSlug: z.string(), name: z.string(), slug: z.string() })
    .nullable()
    .meta({ description: "The product they use, when it has a page here", id: "InterestProduct" }),
  title: z.string(),
  verb: z.enum(InterestVerb),
};

const profileInterestSchema = z.object(interestShape).meta({ id: "ProfileInterest" });

export const beltSchema = z
  .object({ color: z.enum(BELT_COLORS_ORDER), level: z.int() })
  .meta({ id: "ProfileBelt" });

export const personLinkShape = {
  network: z
    .string()
    .nullable()
    .meta({ description: "Such as `linkedin`, or null for any other site" }),
  url: z.string(),
};

const personLinkSchema = z.object(personLinkShape).meta({ id: "PersonLink" });

/** Everything others see of somebody, and nothing they don't: only what its owner shows. */
export const publicPersonSchema = personSummarySchema
  .extend({
    addresses: z
      .object({
        page: pageAddressSchema.meta({ description: "Their page on Zoonk" }),
        site: pageAddressSchema
          .nullable()
          .meta({ description: "Their own address, while they subscribe" }),
      })
      .meta({ id: "PersonAddresses" }),
    belt: beltSchema.nullable().meta({ description: "Null when they don't show it" }),
    contact: z
      .string()
      .nullable()
      .meta({
        description:
          "A `mailto:` or `https:` address to reach them. Null when they gave none, and without an own address",
      }),
    experience: z.array(profilePlaceSchema).meta({ description: "The latest first" }),
    interests: z.array(profileInterestSchema),
    isSearchable: z
      .boolean()
      .meta({ description: "Whether they let search engines list their page" }),
    language: z.string().meta({ description: "The app language they published it in" }),
    links: z.array(personLinkSchema),
    place: z.string().nullable(),
    projects: z.array(profileProjectSchema),
    skills: z.array(profileSkillSchema),
  })
  .meta({ id: "PublicPerson" });

export type PublicPerson = z.infer<typeof publicPersonSchema>;

export const publicProjectSchema = z
  .object({
    ...projectShape,
    about: z.string().nullable(),
    link: personLinkSchema.nullable().meta({ description: "Where it can be seen" }),
    person: personSummarySchema,
    skills: z
      .array(z.object(skillShape).meta({ id: "ProjectSkill" }))
      .meta({ description: "What it took, of the skills they show" }),
  })
  .meta({ id: "PublicProject" });

export type PublicProject = z.infer<typeof publicProjectSchema>;

export const publicSkillSchema = z
  .object({
    ...skillShape,
    person: personSummarySchema,
    projects: z.array(profileProjectSchema).meta({ description: "The projects it shows in" }),
    roles: z
      .array(headlineSchema)
      .meta({ description: "The jobs and studies it shows in, the latest first" }),
    topics: z
      .array(z.string())
      .meta({ description: "What the level they finished or were tested on covers" }),
  })
  .meta({ id: "PublicSkill" });

export type PublicSkill = z.infer<typeof publicSkillSchema>;
