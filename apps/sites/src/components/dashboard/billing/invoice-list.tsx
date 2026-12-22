import { type CompanyInvoice } from "@zoonk/core/brands/billing/bill-contract";
import { listCompanyInvoices } from "@zoonk/core/brands/billing/get-company-bill";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { ExternalLinkIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { usePrice } from "./use-price";

function InvoiceRow({ invoice }: { invoice: CompanyInvoice }) {
  const t = useExtracted();
  const format = useFormatter();
  const price = usePrice();

  const states = {
    due: t({ description: "An invoice that isn't paid yet.", message: "Due" }),
    paid: t({ description: "An invoice that was paid.", message: "Paid" }),
    void: t({ description: "An invoice that was taken back.", message: "Void" }),
  };

  const content = (
    <>
      <ListRowContent>
        <ListRowTitle>
          {format.dateTime(new Date(invoice.createdAt), { dateStyle: "medium" })}
        </ListRowTitle>
        <ListRowDescription>{states[invoice.status]}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing className="font-sans">{price(invoice.amountCents)}</ListRowTrailing>
    </>
  );

  return invoice.url ? (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={invoice.url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {content}
      <ExternalLinkIcon aria-hidden="true" className="text-faint size-4 shrink-0 self-center" />
    </a>
  ) : (
    <ListRow>{content}</ListRow>
  );
}

function Invoices({ invoices }: { invoices: CompanyInvoice[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Invoices")}</PageSectionTitle>
      <ListGroup>
        {invoices.map((invoice) => (
          <InvoiceRow invoice={invoice} key={invoice.id} />
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Past invoices come from Stripe, so the page stands without them when it doesn't answer. */
export async function InvoiceList() {
  const { data, error } = await safeAsync(() => listCompanyInvoices());

  if (error) {
    logWarning("A company's invoices didn't load:", error);
  }

  return data?.status === "ready" && data.invoices.length > 0 ? (
    <Invoices invoices={data.invoices} />
  ) : null;
}
