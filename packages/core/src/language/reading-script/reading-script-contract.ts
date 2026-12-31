import { LANGUAGE_CODE_PATTERN } from "@zoonk/utils/languages";
import { type ReadingScript, type ScriptChoice } from "@zoonk/utils/reading-script";
import { z } from "zod";

export const readingScriptSchema = z
  .enum(["Cyrl", "Latn"])
  .meta({
    description: "A script, as ISO 15924 codes write it: `Cyrl` for Cyrillic, `Latn` for Latin",
    id: "ReadingScript",
  }) satisfies z.ZodType<ReadingScript>;

const scriptChoiceSchema = z
  .object({
    code: readingScriptSchema,
    name: z.string().meta({ description: "The script's name in the learner's language" }),
    sample: z
      .string()
      .meta({ description: "A greeting in the language, written in this script: Здраво, Zdravo" }),
  })
  .meta({ id: "ScriptChoice" }) satisfies z.ZodType<ScriptChoice>;

/** The fields every view of a language a learner reads gains. */
export const readerScriptFields = {
  readingScript: readingScriptSchema
    .nullable()
    .meta({
      description:
        "The script the learner reads the language in, which every text of the language they receive is written in: `Latn` until they choose, null for a language written one way",
    }),
  scriptChoices: z
    .array(scriptChoiceSchema)
    .meta({
      description:
        "The scripts the learner can read the language in (`PUT /me/reading-scripts/{language}`), the one lessons are written in first; empty for a language written one way",
    }),
};

const MAX_LANGUAGE_LENGTH = 10;

/** The language a script is chosen for, as a language goal's `targetLanguage` writes it: `sr`. */
export const readingScriptLanguageSchema = z
  .string()
  .max(MAX_LANGUAGE_LENGTH)
  .regex(LANGUAGE_CODE_PATTERN)
  .meta({ description: "The language, as a language goal's `targetLanguage` writes it: `sr`" });

export const readingScriptInputSchema = z
  .object({ readingScript: readingScriptSchema })
  .strict()
  .meta({ id: "ReadingScriptInput" });

export type ReadingScriptInput = z.infer<typeof readingScriptInputSchema>;

export const learnerReadingScriptSchema = z
  .object({
    language: z.string().meta({ description: "The language, as goals write `targetLanguage`" }),
    readingScript: readingScriptSchema,
  })
  .meta({ id: "LearnerReadingScript" });

export type LearnerReadingScript = z.infer<typeof learnerReadingScriptSchema>;

export type ReaderScriptView = {
  readingScript: ReadingScript | null;
  scriptChoices: ScriptChoice[];
};
