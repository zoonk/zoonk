import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import systemPrompt from "./read-certificate-photo.prompt.md";
import { type TeamsTaskOptions } from "./run-teams-task";

/**
 * The cheapest that sees pictures among the makers we already use. No other takes over when it can't answer:
 * nobody waits for this, and the same four fields are there to type.
 */
const DEFAULT_MODEL = "meta/muse-ember-1.1";

const lineSchema = z.string().nullable();

const schema = z.object({
  doneOn: lineSchema,
  givenBy: lineSchema,
  person: lineSchema,
  subject: z.enum(["certificate", "unreadable", "other"]),
  title: lineSchema,
  validUntil: lineSchema,
});

/** What the paper prints, as it prints it: a day is still words here, and code reads it. */
export type PrintedCertificate = z.output<typeof schema>;

export type ReadCertificatePhotoParams = TeamsTaskOptions & {
  image: Uint8Array;
  mediaType: string;
};

const NOTHING = { doneOn: null, givenBy: null, person: null, title: null, validUntil: null };

function toLine(text: string | null): string | null {
  return (text && toPlainLine(text)) || null;
}

/** Copies what a photo of a certificate prints. It judges nothing: whether it's theirs and still good is code's. */
export async function readCertificatePhoto({
  analytics,
  image,
  mediaType,
  model = DEFAULT_MODEL,
  reasoning = "none",
  useFallback = true,
}: ReadCertificatePhotoParams) {
  const userPrompt = "Read this photo.";

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          messages: [
            {
              content: [
                { data: image, mediaType, type: "file" },
                { text: userPrompt, type: "text" },
              ],
              role: "user",
            },
          ],
          model,
          output: Output.object({ schema }),
          providerOptions: buildProviderOptions({
            fallbackModels: [],
            model,
            serviceTier: taskServiceTier("read-certificate-photo"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "read-certificate-photo",
  });

  failFilteredAnswer(result);
  const { doneOn, givenBy, person, subject, title, validUntil } = result.output;

  const data: PrintedCertificate =
    subject === "certificate"
      ? {
          doneOn: toLine(doneOn),
          givenBy: toLine(givenBy),
          person: toLine(person),
          subject,
          title: toLine(title),
          validUntil: toLine(validUntil),
        }
      : { ...NOTHING, subject };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
