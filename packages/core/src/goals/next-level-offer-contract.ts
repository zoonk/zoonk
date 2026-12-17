import { z } from "zod";
import { LANGUAGE_AIMS } from "../language/aims/language-aims";
import { nextLevelOfferSchema } from "../sets/next-level-offer-schema";

const [courseLevel, higherAim, relatedCourses] = nextLevelOfferSchema.options;

export const pathNextLevelOfferSchema = z
  .discriminatedUnion("kind", [
    courseLevel,
    higherAim.extend({ to: z.enum(LANGUAGE_AIMS) }).meta({ id: "PathNextLevelAim" }),
    relatedCourses,
  ])
  .meta({ id: "PathNextLevelOffer" });

export type PathNextLevelOffer = z.infer<typeof pathNextLevelOfferSchema>;
