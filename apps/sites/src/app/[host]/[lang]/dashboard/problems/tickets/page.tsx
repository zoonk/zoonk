import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { TicketImport } from "@/components/dashboard/ticket-import";
import { getExtracted } from "next-intl/server";

export default async function TicketsPage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/problems", label: t("Questions") }}
      measure="column"
      title={t("What do customers ask you?")}
    >
      <TicketImport />
    </DashboardChildPage>
  );
}
