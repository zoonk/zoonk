import { BuddyGlasses, BuddyKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SuggestedCountry, countryCodeSchema } from "../goals/country-contract";
import { BUDDY_NAME_MAX_LENGTH } from "./buddy-name-limit";
import { type ResolvedBuddy } from "./default-buddy";

export const learningBuddySchema = z
  .object({
    glasses: z.enum(BuddyGlasses).meta({ description: "The buddy's glasses" }),
    kind: z.enum(BuddyKind).meta({ description: "Which buddy" }),
    name: z.string().nullable().meta({ description: "Custom name, or null for the buddy's own" }),
    picked: z.boolean().meta({ description: "True when the learner saved a buddy choice" }),
  })
  .meta({ description: "The chosen buddy, or Zu with round glasses by default", id: "Buddy" });

const buddyInputSchema = z
  .object({
    glasses: z
      .enum(BuddyGlasses)
      .optional()
      .meta({ description: "Round comes with the buddy; the others must be earned first" }),
    kind: z.enum(BuddyKind).meta({ description: "Which buddy" }),
    name: z
      .string()
      .trim()
      .min(1)
      .max(BUDDY_NAME_MAX_LENGTH)
      .nullable()
      .optional()
      .meta({ description: "A custom name, or null to use the buddy's own name" }),
  })
  .strict()
  .meta({ id: "BuddyInput" });

function hasProfileField(input: Record<string, unknown>) {
  return Object.values(input).some((value) => value !== undefined);
}

/** Omitted fields preserve current settings, allowing independent screen updates. */
export const learningProfileUpdateSchema = z
  .object({
    activeGoalId: uuidSchema()
      .nullable()
      .optional()
      .meta({ description: "The goal the tabs show, or null for none" }),
    buddy: buddyInputSchema
      .nullable()
      .optional()
      .meta({ description: "The learner's buddy choice, or null to return to the default buddy" }),
    buddyGlasses: z
      .enum(BuddyGlasses)
      .optional()
      .meta({ description: "The glasses to wear, overriding the glasses in the buddy choice" }),
    homeCountry: countryCodeSchema
      .nullable()
      .optional()
      .meta({
        description:
          "Where the learner lives. It starts as the country they signed in from and they can change it; null clears it, and the next sign-in fills it again. Used for new goals and personal examples, never for prices; existing plans keep their content country.",
      }),
    leftHanded: z
      .boolean()
      .optional()
      .meta({
        description:
          "The learner holds instruments the other way around, so drawings of a neck are mirrored",
      }),
    shareUsageData: z
      .boolean()
      .optional()
      .meta({ description: "Whether Zoonk may record how the learner uses it, for analytics" }),
    soundsEnabled: z
      .boolean()
      .optional()
      .meta({ description: "Sounds for a right answer and for finishing" }),
  })
  .strict()
  .refine(hasProfileField, { error: "At least one profile field must be provided" })
  .meta({ id: "LearningProfileUpdate", override: { minProperties: 1 } });

export type LearningProfileUpdateInput = z.infer<typeof learningProfileUpdateSchema>;

export type LearningProfileView = {
  homeCountry: string | null;
  homeCountryName: string | null;
  suggested: SuggestedCountry[];
  activeGoalId: string | null;
  availableGlasses: BuddyGlasses[];
  buddy: ResolvedBuddy;
  leftHanded: boolean;
  /** Null until the learner chooses. */
  shareUsageData: boolean | null;
  soundsEnabled: boolean;
};
