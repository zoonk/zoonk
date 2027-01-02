import { CertificateKind, ContentAudience, CourseLevel } from "@zoonk/db/enums";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CODE_ALPHABET } from "../_utils/code-alphabet";

export const CERTIFICATE_CODE_LENGTH = 12;

const CERTIFICATE_CODE = new RegExp(`^[${CODE_ALPHABET}]{${CERTIFICATE_CODE_LENGTH}}$`, "u");

/** Reads a code as people type it: any case, with dashes or spaces, I or L for 1 and O for 0. */
export function normalizeCertificateCode(input: string): string | null {
  const code = input
    .toUpperCase()
    .replaceAll(/[\s-]/gu, "")
    .replaceAll(/[IL]/gu, "1")
    .replaceAll("O", "0");

  return CERTIFICATE_CODE.test(code) ? code : null;
}

const countSchema = z.int().min(0);

export const courseCertificateDetailsSchema = z.object({
  /** Missing on certificates earned before it was kept, unless the course is for professionals. */
  audience: z.enum(ContentAudience).nullable().default(null),
  category: z.enum(COURSE_CATEGORIES).nullable(),
  /** A school gave it to a student, whose page says the course, the school, the day and no more. */
  isStudents: z.literal(true).optional(),
  lessonsStudied: countSchema,
  lessonsTestedOut: countSchema,
  minutes: countSchema.nullable(),
  topics: z.array(z.string()),
});

export const languageLevelCertificateDetailsSchema = z.object({
  canDo: z.array(z.string()),
  lessonsStudied: countSchema,
  minutes: countSchema.nullable(),
});

export type CourseCertificateDetails = z.infer<typeof courseCertificateDetailsSchema>;

export type LanguageLevelCertificateDetails = z.infer<typeof languageLevelCertificateDetailsSchema>;

/** A plain shape, so the API can add its links without an `allOf` strict clients can't decode. */
const certificateFactsShape = {
  audience: z
    .enum(ContentAudience)
    .nullable()
    .meta({
      description:
        "Course: whom it was written for when the certificate was earned. Null for a general audience, and for language levels",
    }),
  canDo: z
    .array(z.string())
    .meta({ description: "Language level: what the learner can do, in the certificate's words" }),
  category: z
    .enum(COURSE_CATEGORIES)
    .nullable()
    .meta({ description: "Course: the course's first category, for its subject mark" }),
  code: z
    .string()
    .meta({
      description:
        'The public verification code, 12 characters, written in groups of four on the certificate ("K7QF-2M9X-HD4P")',
    }),
  completedOn: z.iso.date().meta({ description: "The learner-local day it was earned" }),
  courseId: uuidSchema()
    .nullable()
    .meta({ description: "Course: the course while it's public, for a link to its page" }),
  courseLevel: z
    .enum(CourseLevel)
    .nullable()
    .meta({
      description:
        'Course: the level it certifies, named with the title ("Python · Beginner"). Null for a plan certified whole, and for language levels',
    }),
  kind: z.enum(CertificateKind),
  language: z.string().meta({ description: "The locale the certificate's own words are in" }),
  lessonsStudied: countSchema.nullable().meta({ description: "Course and language level" }),
  lessonsTestedOut: countSchema.nullable().meta({ description: "Course: lessons passed by test" }),
  level: z.enum(CEFR_LEVELS).nullable().meta({ description: "Language level: the level finished" }),
  minutes: countSchema
    .nullable()
    .meta({
      description:
        "Course and language level: about how long the studied lessons take, from the plan's estimates; null when unknown",
    }),
  recipientName: z
    .string()
    .nullable()
    .meta({
      description:
        "The learner's profile name, read live, so fixing it fixes every certificate; null when empty: ask for a name before they share, print or download",
    }),
  targetLanguage: z.string().nullable().meta({ description: "Language kinds: the language" }),
  testedAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .meta({
      description: "When the learner passed the independent test for this level, if they did",
    }),
  title: z
    .string()
    .nullable()
    .meta({
      description:
        "Course: its title, as written. Null for language kinds, named from the language",
    }),
  topics: z
    .array(z.string())
    .meta({
      description:
        "Course: the chapters it covers in plan order, the level's for a level and every one for a plan",
    }),
};

/** What a certificate certifies, as anyone may see it: nothing else about the learner leaves. */
export type CertificateFacts = z.infer<z.ZodObject<typeof certificateFactsShape>> & {
  /**
   * Only on one a school gave, which is in no learner's own list. Its `minutes` are then the time really
   * spent, by our clock. The name is null while our team hasn't confirmed the school.
   */
  school?: { isStudents: boolean; name: string | null };
};

export const ownedCertificateShape = {
  ...certificateFactsShape,
  locked: z
    .boolean()
    .meta({
      description:
        "True when the learner earned it without Plus: it's locked, with no code, link, picture or share. It unlocks when they subscribe and stays unlocked after Plus ends",
    }),
  shownAt: z.iso
    .datetime()
    .nullable()
    .meta({
      description:
        "When its award moment was closed (POST /me/certificates/{code}/views); null until then",
    }),
};

export const ownedCertificateFactsSchema = z
  .object(ownedCertificateShape)
  .meta({ description: "One of the learner's own certificates", id: "OwnedCertificateFacts" });

export type OwnedCertificateFacts = z.infer<typeof ownedCertificateFactsSchema>;

export const unshownCertificatesSchema = z
  .array(ownedCertificateFactsSchema)
  .meta({
    description:
      "The learner's certificates whose award moment wasn't closed yet, oldest first, locked ones included; usually empty. POST /me/certificates/{code}/views closes each one's moment. Pictures of an unlocked one: GET /certificates/{code}",
  });
