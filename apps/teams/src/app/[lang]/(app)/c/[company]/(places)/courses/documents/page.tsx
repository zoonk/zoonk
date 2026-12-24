import { AddToDocuments, Documents } from "@/components/courses/documents";
import { getCompanyPath } from "@/lib/company-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/documents">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Documents") };
}

async function DocumentsPart({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      actions={
        <Suspense fallback={null}>
          <AddToDocuments company={company} />
        </Suspense>
      }
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={t("Documents")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Documents company={company} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function DocumentsPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <DocumentsPart params={params} />
    </Suspense>
  );
}
