import { type SchoolBill } from "@zoonk/core/schools/billing/bill-ask";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { ArrowUpRightIcon, FileTextIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** Every invoice Stripe sent, each opening its own page with the file and, when it's owed, how to pay. */
export async function CardInvoices({ invoices }: { invoices: SchoolBill["invoices"] }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <ListGroup>
      {invoices
        .filter(({ status }) => status !== "void")
        .map(({ amountCents, createdAt, currency, id, status, url }) => {
          const isoDate = createdAt.slice(0, "YYYY-MM-DD".length);

          const row = (
            <>
              <ListRowIcon>
                <FileTextIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {formatIsoDate({ isoDate, locale, today: isoDate, year: "always" })}
                </ListRowTitle>
                {status === "due" && (
                  <ListRowDescription className="text-warning-text">
                    {t({ description: "An invoice nobody paid yet.", message: "To pay" })}
                  </ListRowDescription>
                )}
              </ListRowContent>
              <ListRowTrailing>{formatPrice(amountCents, currency, locale)}</ListRowTrailing>
            </>
          );

          return url ? (
            <a
              className={LIST_ROW_INTERACTIVE_CLASS}
              href={url}
              key={id}
              rel="noreferrer"
              target="_blank"
            >
              {row}
              <ArrowUpRightIcon
                aria-hidden="true"
                className="text-muted-foreground size-4 shrink-0 self-center"
              />
            </a>
          ) : (
            <ListRow key={id}>
              {row}
              <ListRowChevronSpace />
            </ListRow>
          );
        })}
    </ListGroup>
  );
}
