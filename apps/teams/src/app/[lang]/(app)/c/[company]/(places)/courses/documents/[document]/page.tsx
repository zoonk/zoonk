import { DocumentMenu } from "@/components/courses/document-menu";
import { DocumentPage, OpenFile } from "@/components/courses/document-page";
import { DocumentUses } from "@/components/courses/document-uses";
import { DocumentPage as DrawnPage } from "@/components/look/document-page";
import { ThingHead } from "@/components/look/thing-head";
import { getCompanyPath } from "@/lib/company-paths";
import { getDocumentPage, getDocuments, getTrainings } from "@/lib/my-trainings";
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

  const [documents, trainings] = await Promise.all([
    getDocuments(company).then(readyOrMissing),
    getTrainings(company).then(readyOrMissing),
  ]);

  const document = documents.find(({ id }) => id === documentId);

  const courses = trainings.filter(({ id }) =>
    document?.courses.some((course) => course.id === id),
  );

  return (
    <PlaceChildPage
      actions={
        <>
          {seen.isFile && (
            <OpenFile company={company} documentId={documentId} page={seen.page?.number ?? 1} />
          )}
          {document && <DocumentMenu company={company} document={document} />}
        </>
      }
      back={{ href: getCompanyPath(company, DOCUMENTS_PATH), label: t("Documents") }}
      header={
        <ThingHead
          art={<DrawnPage className="aspect-3/4 h-[72%] w-auto" />}
          picture={null}
          title={seen.title}
        >
          {document && <DocumentUses company={company} courses={courses} document={document} />}
        </ThingHead>
      }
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
