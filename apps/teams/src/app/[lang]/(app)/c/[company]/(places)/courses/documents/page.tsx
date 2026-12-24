import { CompanyChildPage } from "@/components/app/company-child-page";
import { AddToDocuments, Documents } from "@/components/courses/documents";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/courses/documents">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Documents") };
}

async function Listed({ params }: Pick<Props, "params">) {
  const { company } = await params;
  return <Documents company={company} />;
}

async function Add({ params }: Pick<Props, "params">) {
  const { company } = await params;
  return <AddToDocuments company={company} />;
}

export default async function DocumentsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      actions={<Add params={params} />}
      back={{ label: t("Courses"), path: "/courses" }}
      params={params}
      title={t("Documents")}
    >
      <Listed params={params} />
    </CompanyChildPage>
  );
}
