import "server-only";
import { type OnboardingDraft } from "@zoonk/db";
import {
  type MaterialSource,
  formatMaterialPages,
  selectMaterialPages,
  toMaterialPages,
} from "../../../library/sources/material-pages";
import { CSV_CONTENT_TYPE } from "../../../library/sources/source-limits";
import { loadDraftMaterial } from "../../../view-models/onboarding/_utils/draft-material";
import { shortenTable, toTableLines } from "./file-table";

const MAX_FILE_CHARACTERS = 12_000;

export type RequestFiles = {
  /** Each file whole, so a chart is drawn from one of them. */
  files: { id: string; text: string; title: string }[];
  /** What a model reads of them. */
  text: string;
  /** Everything they say, which a number is checked against. */
  whole: string;
};

function isTable(source: MaterialSource): boolean {
  return source.mimeType === CSV_CONTENT_TYPE;
}

/**
 * Internal: the draft must come from its own person's authorized run. Null without a file that says
 * something.
 */
export async function loadRequestFiles(
  draft: Pick<OnboardingDraft, "organizationId" | "prompt" | "sourceIds" | "userId">,
): Promise<RequestFiles | null> {
  const sources = await loadDraftMaterial(draft);

  if (sources.length === 0) {
    return null;
  }

  const tables = sources.filter((source) => isTable(source));

  const pages = selectMaterialPages({
    maxCharacters: MAX_FILE_CHARACTERS,
    pages: toMaterialPages(sources.filter((source) => !isTable(source))),
    query: draft.prompt,
  });

  const text = [
    ...tables.map(
      (table) =>
        `${table.title}:\n${shortenTable({
          maxCharacters: Math.floor(MAX_FILE_CHARACTERS / tables.length),
          text: table.text,
        })}`,
    ),
    ...(pages.length > 0 ? [formatMaterialPages(pages)] : []),
  ].join("\n\n");

  const files = sources.map((source) => ({
    id: source.id,
    text: isTable(source) ? toTableLines(source.text).join("\n") : source.text,
    title: source.title,
  }));

  return { files, text, whole: files.map((file) => file.text).join("\n") };
}
