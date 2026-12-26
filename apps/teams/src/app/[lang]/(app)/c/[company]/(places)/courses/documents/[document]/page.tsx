import { DocumentPage, OpenFile } from "@/components/courses/document-page";
import { getCompanyPath } from "@/lib/company-paths";
import { getDocumentPage } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { DOCUMENTS_PATH } from "@/lib/training-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/documents/[document]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Document") };
}

async function readPage({ params, searchParams }: Props) {
  const [{ company, document: documentId }, asked] = await Promise.all([params, searchParams]);
  const page = Number(asked.page);

  const seen = await getDocumentPage({
    company,
    documentId,
    page: Number.isInteger(page) && page > 0 ? page : undefined,
    pointId: typeof asked.rule === "string" ? asked.rule : undefined,
  });

  return { company, documentId, seen: readyOrMissing(seen) };
}

async function Document(props: Props) {
  const [t, { company, documentId, seen }] = await Promise.all([getExtracted(), readPage(props)]);

  return (
    <PlaceChildPage
      actions={
        seen.isFile && (
          <OpenFile company={company} documentId={documentId} page={seen.page?.number ?? 1} />
        )
      }
      back={{ href: getCompanyPath(company, DOCUMENTS_PATH), label: t("Documents") }}
      title={seen.title}
    >
      <DocumentPage company={company} documentId={documentId} seen={seen} />
    </PlaceChildPage>
  );
}

export default async function DocumentRoute(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton back={t("Documents")}>
          <RowsSkeleton lead />
        </PlaceChildPageSkeleton>
      }
    >
      <Document {...props} />
    </Suspense>
  );
}
