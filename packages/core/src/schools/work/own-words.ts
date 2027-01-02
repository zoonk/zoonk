import "server-only";
import { z } from "zod";
import { seal, unseal } from "../access/seal";

const wordsSchema = z.array(z.string());

/** What a student wrote, one text for each box they wrote in. */
export function sealWords(words: readonly string[]): string {
  return seal(JSON.stringify(words));
}

/** For whoever may read this student's work. */
export function openWords(sealed: string): string[] {
  return wordsSchema.parse(JSON.parse(unseal(sealed)));
}
