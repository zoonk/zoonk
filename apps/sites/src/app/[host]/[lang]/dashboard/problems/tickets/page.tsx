import { TicketImport } from "@/components/dashboard/ticket-import";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

export default async function TicketsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/dashboard/problems", label: t("Problems") }}
      measure="column"
      title={t("What do customers ask you?")}
    >
      <TicketImport />
    </PlaceChildPage>
  );
}
