import { type Source } from "@zoonk/db";
import { type MaterialSource } from "./material-pages";
import { SOURCE_READING, getSourceReadStatus } from "./source-read-status";

export const MATERIAL_SOURCE = [
  "contentHash",
  "extractedText",
  "id",
  "mimeType",
  "title",
  ...SOURCE_READING,
] as const;

type MaterialRow = Pick<Source, (typeof MATERIAL_SOURCE)[number]>;

export function toReadableMaterial(sources: readonly MaterialRow[]): MaterialSource[] {
  return sources.flatMap(({ extractedText, hasReadableText, readState, ...source }) =>
    getSourceReadStatus({ hasReadableText, readState }) === "readable" && extractedText !== null
      ? [{ ...source, text: extractedText }]
      : [],
  );
}
