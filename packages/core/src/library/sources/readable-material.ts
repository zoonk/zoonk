import { type Source } from "@zoonk/db";
import { type MaterialSource } from "./material-pages";
import { getSourceReadStatus, sourceReadStatusFields } from "./source-read-status";

export const materialSourceFields = {
  columns: {
    contentHash: true,
    extractedText: true,
    id: true,
    mimeType: true,
    ...sourceReadStatusFields.columns,
    title: true,
  },
} as const;

type MaterialRow = Pick<Source, keyof (typeof materialSourceFields)["columns"]>;

export function toReadableMaterial(sources: readonly MaterialRow[]): MaterialSource[] {
  return sources.flatMap(({ extractedText, hasReadableText, readState, ...source }) =>
    getSourceReadStatus({ hasReadableText, readState }) === "readable" && extractedText !== null
      ? [{ ...source, text: extractedText }]
      : [],
  );
}
