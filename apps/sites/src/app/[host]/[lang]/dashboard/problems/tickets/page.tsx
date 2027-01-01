import { TicketImport } from "@/components/dashboard/ticket-import";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

export default async function TicketsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/dashboard/problems",
        label: t({
          description:
            "[asked-questions] What people sent a company from its page, as a page of its dashboard.",
          id: "askedQuestions",
          message: "Questions",
        }),
      }}
      measure="column"
      title={t("What do customers ask you?")}
    >
      <TicketImport />
    </PlaceChildPage>
  );
}
