import { type Source } from "@zoonk/db";
import { toSourceTitle } from "./source-contract";

export type SourceCitation = {
  checkedAt: Date;
  publisher: string | null;
  title: string;
  url: string | null;
};

export type ItemCitation = {
  checkedAt: Date | null;
  publisher: string | null;
  text: string;
  title: string | null;
  url: string | null;
};

type CitedSource = Pick<Source, "fetchedAt" | "publisher" | "structure" | "title" | "url">;

export const citedSourceSelect = {
  columns: { fetchedAt: true, publisher: true, structure: true, title: true, url: true },
} as const;

export function toSourceCitation(source: CitedSource): SourceCitation {
  return {
    checkedAt: source.fetchedAt,
    publisher: source.publisher,
    title: toSourceTitle(source),
    url: source.url,
  };
}

export function toItemCitation({
  source,
  sourceCitation,
}: {
  source: CitedSource | null;
  sourceCitation: string | null;
}): ItemCitation | null {
  if (!sourceCitation) {
    return null;
  }

  return {
    checkedAt: source?.fetchedAt ?? null,
    publisher: source?.publisher ?? null,
    text: sourceCitation,
    title: source ? toSourceTitle(source) : null,
    url: source?.url ?? null,
  };
}
