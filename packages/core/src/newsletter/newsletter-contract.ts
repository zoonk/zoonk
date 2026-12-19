import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

/** The longest address SMTP delivers to. */
const MAX_EMAIL_LENGTH = 254;

const newsletterLocaleSchema = z
  .enum(SUPPORTED_LOCALES)
  .meta({ description: "The app language the newsletter is written in for this address" });

/** A typed signup from a page without an account, normalized like `normalizeEmailAddress`. */
export const newsletterSignupSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(MAX_EMAIL_LENGTH)),
    locale: newsletterLocaleSchema,
  })
  .strict();

export type NewsletterSignupInput = z.infer<typeof newsletterSignupSchema>;

const newsletterSubscribedSchema = z
  .boolean()
  .meta({ description: "Whether the account's email address gets the newsletter" });

export const newsletterResponseSchema = z
  .object({ subscribed: newsletterSubscribedSchema })
  .meta({ id: "NewsletterResponse" });

export type NewsletterView = z.infer<typeof newsletterResponseSchema>;

export const newsletterUpdateSchema = z
  .object({ locale: newsletterLocaleSchema, subscribed: newsletterSubscribedSchema })
  .strict()
  .meta({ id: "NewsletterUpdate" });

export type NewsletterUpdateInput = z.infer<typeof newsletterUpdateSchema>;
