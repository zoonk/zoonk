import "server-only";
import { z } from "zod";
import { digestSecret } from "../access/seal";
import { isSame } from "../keys/derive-key";

/** What came with an answer: a photo, a paper or a voice, stored before the answer names it. */
export const storedFileSchema = z.strictObject({ pathname: z.string(), proof: z.string() });
export type StoredFile = z.output<typeof storedFileSchema>;

/** Under the school's own folder and the message's copy it answers, so one question decides who opens it. */
export function getAnswerFolder({
  deliveryId,
  schoolId,
}: {
  deliveryId: string;
  schoolId: string;
}): string {
  return `schools/${schoolId}/messages/${deliveryId}`;
}

/** Only our own upload makes one, so an answer can't name a file it didn't send. */
export function signAnswerFile({
  deliveryId,
  pathname,
}: {
  deliveryId: string;
  pathname: string;
}): string {
  return digestSecret(`answer-file:${deliveryId}:${pathname}`);
}

export function readStoredFile({
  deliveryId,
  file,
}: {
  deliveryId: string;
  file: StoredFile | null;
}): string | null {
  return file && isSame(signAnswerFile({ deliveryId, pathname: file.pathname }), file.proof)
    ? file.pathname
    : null;
}
