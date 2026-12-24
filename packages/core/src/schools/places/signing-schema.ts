import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { sourceSchema } from "./source-schema";

/** A country's free translator of written words into its sign language, for a student who signs. */
export const signingSchema = z.strictObject({
  from: z.string().min(2).describe("The written language it reads"),
  name: z.string().min(1).describe("The sign language, as whoever signs it writes it"),
  source: sourceSchema,
  translator: z.enum(["vlibras"]),
});

/** What signs the words on a student's page. */
export const shownSigningSchema = signingSchema
  .pick({ name: true, translator: true })
  .extend({
    /** Whose words are on the page, for whoever turns it on there. */
    classSubjectId: uuidSchema(),
    /** Known only once it's on: in mathematics "um quarto" is a number, and elsewhere a room. */
    isMath: z.boolean(),
    /** This student turned it on, once, for every lesson and on any device. */
    isOn: z.boolean(),
    personId: uuidSchema(),
  })
  .meta({ id: "Signing" });
export type Signing = z.infer<typeof shownSigningSchema>;

/** The same for a page of questions, with the ones it may sign. */
export const signedQuestionsSchema = z
  .object({ questionIds: z.array(z.string()), signing: shownSigningSchema })
  .meta({ id: "SignedQuestions" });
export type SignedQuestions = z.infer<typeof signedQuestionsSchema>;
