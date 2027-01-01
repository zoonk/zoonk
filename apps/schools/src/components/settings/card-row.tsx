"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CreditCardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePlanChange } from "./use-plan-change";

/** The card and who gets the invoices, both changed on Stripe's own page. */
export function CardRow({ email, schoolId }: { email: string | null; schoolId: string }) {
  const t = useExtracted();
  const { busy, send } = usePlanChange();

  return (
    <ListRowButton
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={() => send({ schoolId, what: "cardPage" })}
    >
      <ListRowIcon>
        <CreditCardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description: "Opens where a school changes its card and who its invoices go to.",
            message: "Card and invoices",
          })}
        </ListRowTitle>
        {email && (
          <ListRowDescription>
            {t({
              description:
                "[goes-to] Under the row about the card: the address that gets each invoice.",
              message: "Sent to {email}",
              values: { email },
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
    </ListRowButton>
  );
}
