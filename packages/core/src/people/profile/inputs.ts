import { InterestVerb, ProfileRoleKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { profileDateSchema } from "../public/contract";
import { PAGE_ROW_LIMITS, PAGE_TEXT_LIMITS } from "./page-limits";

/** PostgreSQL stores no null character. */
const text = () =>
  z
    .string()
    .overwrite((value) => value.replaceAll("\0", ""))
    .trim();

const words = (limit: number) => text().min(1).max(limit);

/** Apple's client leaves out a key whose value is null, so an absent one reads as null. */
const optionalWords = (limit: number) =>
  text()
    .max(limit)
    .transform((value) => value || null)
    .nullable()
    .default(null);

const optionalId = uuidSchema().nullable().default(null);

const httpsUrlSchema = webUrlSchema
  .max(PAGE_TEXT_LIMITS.url)
  .refine((value) => value.startsWith("https://"), {
    error: "must be a web address that starts with https://",
  });

const newId = uuidSchema().meta({
  description: "An id the client makes, so sending it twice adds it once",
});

function isContact(value: string): boolean {
  return !value || z.email().safeParse(value).success || httpsUrlSchema.safeParse(value).success;
}

const contactSchema = text()
  .max(PAGE_TEXT_LIMITS.contact)
  .refine((value) => isContact(value), {
    error: "must be an email address or a web address that starts with https://",
  });

export const pageDetailsInputSchema = z
  .object({
    contact: contactSchema
      .optional()
      .meta({ description: "An email address or an https address. Empty takes it off" }),
    isSearchable: z.boolean().optional(),
    line: text().max(PAGE_TEXT_LIMITS.line).optional().meta({ description: "Empty takes it off" }),
    place: text()
      .max(PAGE_TEXT_LIMITS.place)
      .optional()
      .meta({ description: "Empty takes it off" }),
    showsBelt: z.boolean().optional(),
    showsPhoto: z.boolean().optional(),
    showsPlace: z
      .boolean()
      .optional()
      .meta({ description: "Whether others see `place`, which stays its owner's either way" }),
  })
  .strict()
  .meta({ description: "Only what's sent changes", id: "PageDetailsInput" });

export type PageDetailsInput = z.infer<typeof pageDetailsInputSchema>;

const linkShape = { url: httpsUrlSchema };

export const linkInputSchema = z.object(linkShape).strict().meta({ id: "PageLinkInput" });
export type LinkInput = z.infer<typeof linkInputSchema>;

const FIRST_YEAR = 1900;
const LAST_YEAR = 2100;

const roleDate = profileDateSchema
  .extend({ year: z.int().min(FIRST_YEAR).max(LAST_YEAR) })
  .strict()
  .nullable()
  .default(null);

const roleShape = {
  ended: roleDate,
  isCurrent: z.boolean(),
  kind: z.enum(ProfileRoleKind),
  line: optionalWords(PAGE_TEXT_LIMITS.roleLine),
  organizationId: optionalId.meta({
    description:
      "The company or school they picked. Null with the same name takes the link off for good. A new name with no id starts a lookup",
  }),
  placeName: words(PAGE_TEXT_LIMITS.placeName),
  started: roleDate,
  title: words(PAGE_TEXT_LIMITS.roleTitle),
};

function toMonths({ month, year }: { month: number | null; year: number }, missing: number) {
  return year * 12 + (month ?? missing);
}

/** A job that goes on has no end, and one without months may start and end in the same year. */
function hasPossibleDates({
  ended,
  isCurrent,
  started,
}: Pick<z.infer<z.ZodObject<typeof roleShape>>, "ended" | "isCurrent" | "started">): boolean {
  if (!ended) {
    return true;
  }

  return !isCurrent && (!started || toMonths(started, 1) <= toMonths(ended, 12));
}

const DATES_ERROR = { error: "It can't end before it started, or while it goes on" };

export const roleInputSchema = z
  .object(roleShape)
  .strict()
  .refine((role) => hasPossibleDates(role), DATES_ERROR)
  .meta({
    description:
      "The whole job or school as it now reads. A new title, date or company takes the company's confirmation off, and a new company its email proof",
    id: "PageRoleInput",
  });

export type RoleInput = z.infer<typeof roleInputSchema>;

const skillIds = z
  .array(uuidSchema())
  .max(PAGE_ROW_LIMITS.skills)
  .default([])
  .meta({ description: "Which of their skills it took" });

const projectInputShape = {
  about: optionalWords(PAGE_TEXT_LIMITS.about),
  line: optionalWords(PAGE_TEXT_LIMITS.projectLine),
  roleId: optionalId.meta({ description: "Which of their jobs they made it at" }),
  skillIds,
  title: words(PAGE_TEXT_LIMITS.projectTitle),
  url: httpsUrlSchema.nullable().default(null),
};

export const projectInputSchema = z
  .object(projectInputShape)
  .strict()
  .meta({
    description: "The whole project as it now reads, but its picture",
    id: "PageProjectInput",
  });

export type ProjectInput = z.infer<typeof projectInputSchema>;

const skillInputShape = {
  projectIds: z.array(uuidSchema()).max(PAGE_ROW_LIMITS.projects).default([]),
  roleIds: z.array(uuidSchema()).max(PAGE_ROW_LIMITS.roles).default([]),
};

export const skillInputSchema = z
  .object({
    ...skillInputShape,
    name: words(PAGE_TEXT_LIMITS.skill)
      .optional()
      .meta({ description: "Only for one they typed. Without it the name stays" }),
  })
  .strict()
  .meta({ description: "Where the skill shows, and its name", id: "PageSkillInput" });

export type SkillInput = z.infer<typeof skillInputSchema>;

const interestInputShape = {
  line: optionalWords(PAGE_TEXT_LIMITS.interestLine),
  productId: optionalId.meta({ description: "The product they use, only for `use`" }),
  title: words(PAGE_TEXT_LIMITS.interest),
  verb: z.enum(InterestVerb),
};

export const interestInputSchema = z
  .object(interestInputShape)
  .strict()
  .meta({ id: "PageInterestInput" });

export type InterestInput = z.infer<typeof interestInputSchema>;

export const newLinkSchema = z
  .object({ ...linkShape, id: newId })
  .strict()
  .meta({ id: "NewPageLink" });

export const newRoleSchema = z
  .object({ ...roleShape, id: newId })
  .strict()
  .refine((role) => hasPossibleDates(role), DATES_ERROR)
  .meta({ id: "NewPageRole" });

export const newProjectSchema = z
  .object({ ...projectInputShape, id: newId })
  .strict()
  .meta({ id: "NewPageProject" });

export const newSkillSchema = z
  .object({ ...skillInputShape, id: newId, name: words(PAGE_TEXT_LIMITS.skill) })
  .strict()
  .meta({ id: "NewPageSkill" });

export const newInterestSchema = z
  .object({ ...interestInputShape, id: newId })
  .strict()
  .meta({ id: "NewPageInterest" });

export type NewLink = z.infer<typeof newLinkSchema>;
export type NewRole = z.infer<typeof newRoleSchema>;
export type NewProject = z.infer<typeof newProjectSchema>;
export type NewSkill = z.infer<typeof newSkillSchema>;
export type NewInterest = z.infer<typeof newInterestSchema>;

const PAGE_SECTIONS = ["interests", "links", "projects", "roles", "skills"] as const;

export type PageSection = (typeof PAGE_SECTIONS)[number];

export const pageVisibilityInputSchema = z
  .object({
    id: uuidSchema(),
    isOnProductPage: z
      .boolean()
      .optional()
      .meta({
        description: "Interests: whether the product's own page names them. Without it, it stays",
      }),
    isShown: z.boolean(),
    replacesId: uuidSchema()
      .optional()
      .meta({
        description:
          "Skills: the one they typed that a passed test takes the place of, with its order and where it shows",
      }),
    section: z.enum(PAGE_SECTIONS),
  })
  .strict()
  .meta({ description: "One thing's switch", id: "PageVisibilityInput" });

export type PageVisibilityInput = z.infer<typeof pageVisibilityInputSchema>;

export const pageOrderInputSchema = z
  .object({
    ids: z
      .array(uuidSchema())
      .min(1)
      .max(PAGE_ROW_LIMITS.skills)
      .meta({ description: "In the new order. Any left out come after, in the order they had" }),
    section: z.enum(["interests", "links", "projects", "skills"]),
  })
  .strict()
  .meta({ id: "PageOrderInput" });

export type PageOrderInput = z.infer<typeof pageOrderInputSchema>;
