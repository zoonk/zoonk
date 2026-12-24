"use client";

import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Badge } from "@zoonk/ui/components/badge";
import { Spinner } from "@zoonk/ui/components/spinner";
import { LockIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { ORIGIN_ICONS, usePageCount } from "./document-words";
import { type Company, WebsiteMark } from "./website-mark";

function DocumentState({ document }: { document: DocumentSummary }) {
  const t = useExtracted();

  if (document.reading) {
    return (
      <Spinner
        aria-label={t({
          description: "[being-read] Our AI is reading the document or jobs page.",
          id: "beingRead",
          message: "Reading",
        })}
        className="size-3.5"
      />
    );
  }

  return (
    document.problem && (
      <TriangleAlertIcon
        aria-label={t("Couldn’t be read")}
        className="text-warning size-4"
        role="img"
      />
    )
  );
}

function FileRow({ document }: { document: DocumentSummary }) {
  const t = useExtracted();
  const count = usePageCount(document);
  const Icon = ORIGIN_ICONS[document.origin];

  return (
    <ListRowLink href={`/dashboard/sources/${document.id}`}>
      <ListRowLeading>
        <span className="flex size-6 items-center justify-center">
          <Icon aria-hidden="true" className="size-[70%]" />
        </span>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="wrap-anywhere">{document.title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {document.use === "team" && (
          <LockIcon aria-label={t("Team only")} className="size-3.5" role="img" />
        )}
        {count}
        <DocumentState document={document} />
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** What it brought to the page, or that nobody showed it's theirs yet. */
function useWebsiteLine({ products, website }: DocumentSummary): string | null {
  const t = useExtracted();
  const format = useFormatter();

  if (website && !website.isOwn) {
    return t({
      description: "[your-website] It is a website the company added: show that it belongs to you.",
      id: "showWebsiteIsYours",
      message: "Show it’s yours",
    });
  }

  return products.length > 0
    ? format.list(
        products.map((product) => product.name),
        { style: "short", type: "unit" },
      )
    : null;
}

function WebsiteRow({ company, document }: { company: Company; document: DocumentSummary }) {
  const t = useExtracted();
  const line = useWebsiteLine(document);
  const found = document.website?.found ?? 0;

  return (
    <ListRowLink href={`/dashboard/sources/${document.id}`}>
      <ListRowLeading>
        <WebsiteMark className="size-6" company={company} document={document} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="wrap-anywhere">{document.title}</ListRowTitle>
        {line && <ListRowDescription className="line-clamp-1">{line}</ListRowDescription>}
      </ListRowContent>
      <ListRowTrailing>
        {document.use === "team" && (
          <LockIcon aria-label={t("Team only")} className="size-3.5" role="img" />
        )}
        {found > 0 && !document.reading && (
          <Badge variant="success">
            {t({
              description:
                "On a company's website in a list: how many of its products the company's page doesn't have yet.",
              message: "{count, plural, one {# new} other {# new}}",
              values: { count: found },
            })}
          </Badge>
        )}
        <DocumentState document={document} />
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** The company's websites, then what else its lessons are written from. */
export function DocumentRows({
  company,
  documents,
}: {
  company: Company;
  documents: DocumentSummary[];
}) {
  const t = useExtracted();
  const websites = documents.filter((document) => document.origin === "site");
  const others = documents.filter((document) => document.origin !== "site");

  return (
    <>
      {websites.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Your websites")}</PageSectionTitle>
          <ListGroup>
            {websites.map((document) => (
              <WebsiteRow company={company} document={document} key={document.id} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {others.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Files and folders")}</PageSectionTitle>
          <ListGroup>
            {others.map((document) => (
              <FileRow document={document} key={document.id} />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
