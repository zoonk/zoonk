"use client";

import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { LockIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ORIGIN_ICONS, usePageCount } from "./document-words";

function DocumentState({ document }: { document: DocumentSummary }) {
  const t = useExtracted();
  const count = usePageCount(document);

  if (document.reading) {
    return (
      <>
        {count}
        <Spinner
          aria-label={t({
            description: "[being-read] Our AI is reading the document or jobs page.",
            id: "beingRead",
            message: "Reading",
          })}
          className="size-3.5"
        />
      </>
    );
  }

  return (
    <>
      {count}
      {document.problem && (
        <TriangleAlertIcon
          aria-label={t("Couldn’t be read")}
          className="text-warning size-4"
          role="img"
        />
      )}
    </>
  );
}

function DocumentRow({ document }: { document: DocumentSummary }) {
  const t = useExtracted();
  const Icon = ORIGIN_ICONS[document.origin];

  return (
    <ListRowLink href={`/dashboard/docs/${document.id}`}>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="wrap-anywhere">{document.title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {document.use === "team" && (
          <LockIcon aria-label={t("Team only")} className="size-3.5" role="img" />
        )}
        <DocumentState document={document} />
      </ListRowTrailing>
    </ListRowLink>
  );
}

export function DocumentRows({ documents }: { documents: DocumentSummary[] }) {
  return (
    <ListGroup>
      {documents.map((document) => (
        <DocumentRow document={document} key={document.id} />
      ))}
    </ListGroup>
  );
}
