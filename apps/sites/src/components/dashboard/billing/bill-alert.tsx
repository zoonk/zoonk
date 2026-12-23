import { getCompanyBill } from "@zoonk/core/brands/billing/get-company-bill";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TriangleAlertIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** What stops learners' lessons from being free, for the owner who can put it right. */
export async function BillAlert() {
  const [t, bill] = await Promise.all([getExtracted(), getCompanyBill()]);

  if (bill.status !== "ready") {
    return null;
  }

  const isUnpaid = bill.plan.status === "pastDue";

  return isUnpaid || bill.month?.limitReached ? (
    <ListGroup>
      <ListRowLink href="/dashboard/settings/billing">
        <ListRowIcon>
          <TriangleAlertIcon aria-hidden="true" className="text-warning-text" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{isUnpaid ? t("Payment failed") : t("Monthly limit reached")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
