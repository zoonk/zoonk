import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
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

export type PrintedCertificate = z.output<typeof schema>;

export type ReadCertificatePhotoParams = TeamsTaskOptions & {
  image: Uint8Array;
  mediaType: string;
};

const NOTHING = { doneOn: null, givenBy: null, person: null, title: null, validUntil: null };

function toLine(text: string | null): string | null {
  return (text && toPlainLine(text)) || null;
}

/** It judges nothing: whether it's theirs and still good is code's. */
export async function readCertificatePhoto({
  analytics,
  image,
  mediaType,
  model = DEFAULT_MODEL,
  reasoning = "none",
  useFallback = true,
}: ReadCertificatePhotoParams) {
  const userPrompt = "Read this photo.";

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: [],
    file: { data: image, mediaType },
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("read-certificate-photo"),
    systemPrompt,
    task: "read-certificate-photo",
    useFallback,
    userPrompt,
  });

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
