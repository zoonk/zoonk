import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { AddDocument } from "@/components/dashboard/docs/add-document";
import { getExtracted } from "next-intl/server";

export default async function NewDocumentPage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/docs", label: t("Docs") }}
      measure="column"
      title={t("Add a document")}
    >
      <AddDocument />
    </DashboardChildPage>
  );
}
