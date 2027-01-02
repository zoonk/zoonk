import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { languageCodeSchema } from "../library/steps/contract/content-schemas";

export const NEW_SPEECH_CLIP_MAX_CHARACTERS = 600;

export function normalizeSpeechText(text: string): string {
  return text.normalize("NFC").replaceAll(/\s+/gu, " ").trim();
}

export const speechClipInputSchema = z.object({
  language: languageCodeSchema
    .refine((language) => isTTSSupportedLanguage(language), {
      error: "There's no voice for this language",
    })
    .meta({ description: 'The language the text is in, such as "it", "es" or "pt-BR"' }),
  personal: z
    .boolean()
    .default(false)
    .meta({
      description:
        "The words are the learner's own (a better version of what they said in a call): the clip is kept for them alone, in their private files, never shared",
    }),
  romanization: z
    .string()
    .trim()
    .min(1)
    .max(NEW_SPEECH_CLIP_MAX_CHARACTERS)
    .optional()
    .meta({
      description:
        'How this line reads in Latin letters, as the lesson gives it ("ma shlomekh?"). It picks the right clip when the same spelling can be said more than one way, and changes nothing otherwise',
    }),
  text: z
    .string()
    .trim()
    .min(1)
    .meta({
      description:
        "What the clip says: a word, a sentence or a passage. New clips accept up to 600 characters; prepared recordings may be longer",
    }),
});

export type SpeechClipInput = z.input<typeof speechClipInputSchema>;

export const speechClipSchema = z.object({
  checking: z
    .boolean()
    .meta({
      description:
        "The clip was just voiced and is still being checked for speech or sound after its text. One that fails is voiced again, and asking again for the same text returns the new `url`",
    }),
  durationMs: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .meta({ description: "How long the clip plays, when known" }),
  id: uuidSchema(),
  language: z.string(),
  url: z
    .url()
    .meta({
      description:
        "The MP3 file to play: a shared clip's public file, or a personal one's file route, which only its learner can read",
    }),
});

export type SpeechClip = z.infer<typeof speechClipSchema>;
