"use client";

import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { useExtracted, useFormatter } from "next-intl";
import { BeingReadSpinner } from "../../being-read-spinner";
import { FactList } from "../fact-list";
import { useViewerDay } from "../use-viewer-day";
import { useDocumentUses, usePageCount } from "./document-words";

export function DocumentFacts({
  document,
  lessons,
}: {
  document: DocumentSummary;
  lessons: number;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const day = useViewerDay();
  const use = useDocumentUses().find(({ value }) => value === document.use);
  const count = usePageCount(document);

  const facts = [
    use &&
      !document.website && {
        name: t({
          description: "[audience] Whom a company's document is for, such as its customers.",
          id: "documentAudience",
          message: "For",
        }),
        value: use.label,
      },
    (count || document.reading) && {
      name: t("Size"),
      value: (
        <span className="flex items-center gap-2">
          {count ??
            t({
              description: "[being-read] Our AI is reading the document or jobs page.",
              id: "beingRead",
              message: "Reading",
            })}
          {document.reading && <BeingReadSpinner className="size-3.5" />}
        </span>
      ),
    },
    document.readAt && {
      name: t("Last read"),
      value: day(document.readAt, { dateStyle: "medium" }),
    },
    lessons > 0 && { name: t("Lessons"), value: format.number(lessons) },
  ].filter((fact) => typeof fact === "object" && fact !== null);

  return <FactList facts={facts} />;
}
