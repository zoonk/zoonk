import { isCountryCode } from "@zoonk/utils/countries";
import { z } from "zod";

export const countryCodeSchema = z.string().refine(isCountryCode, { error: "Unknown country" });
export const countryChoiceSchema = z.object({ code: countryCodeSchema, name: z.string() });

export const goalRebuildSchema = z
  .enum(["none", "preparing", "failed", "limitReached", "signUpRequired"])
  .meta({
    description:
      "The goal's curriculum rebuild, shared by a country and an audience change and by an onboarding answer: `preparing` while new lessons are written (the current ones stay playable), `failed` when writing them stopped and can be retried, `limitReached` when the day's AI allowance refused it and it can be retried on a new day, `signUpRequired` when a guest needs an account for it, which starts it again",
  });

export type GoalRebuild = z.infer<typeof goalRebuildSchema>;

export const countryPickerChoiceSchema = countryChoiceSchema.meta({ id: "CountryPickerChoice" });

export const goalContentCountrySchema = countryChoiceSchema
  .extend({
    editable: z.boolean(),
    kind: z.enum(["content", "exam"]),
    rebuild: goalRebuildSchema,
    source: z.enum(["said", "home", "picked", "default"]),
  })
  .meta({ id: "GoalContentCountry" });

export type GoalContentCountry = z.infer<typeof goalContentCountrySchema>;

export const MAX_SUGGESTED_COUNTRIES = 8;

const suggestedCountrySchema = countryPickerChoiceSchema.extend({
  tag: z.literal("home").nullable(),
});
export const suggestedCountriesSchema = z
  .array(suggestedCountrySchema)
  .max(MAX_SUGGESTED_COUNTRIES);
export type SuggestedCountry = z.infer<typeof suggestedCountrySchema>;

export const goalCountryFieldsSchema = z.object({
  contentCountry: goalContentCountrySchema
    .nullable()
    .meta({
      description:
        "The content or exam country row; null for general goals, older unclassified goals, an unanswered country question, and own-country or international exams.",
    }),
  countryDependent: z
    .boolean()
    .meta({
      description:
        "True for a learn goal read as country-dependent, including an older goal after an explicit country change. False for general, unclassified, exam, and language goals.",
    }),
  examCountry: countryChoiceSchema.nullable(),
  examplesCountry: countryChoiceSchema.nullable(),
  languageCountry: countryChoiceSchema.nullable(),
  suggested: suggestedCountriesSchema,
});
export type GoalCountryFields = z.infer<typeof goalCountryFieldsSchema>;
