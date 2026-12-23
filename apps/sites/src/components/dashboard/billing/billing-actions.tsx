"use client";

import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { CircleXIcon, CreditCardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useProtectedAction } from "../use-protected-action";

/** Stripe's own page for the card, the billing details and past invoices, once a passkey approves it. */
function usePortal() {
  const { ask, pending } = useProtectedAction();

  return {
    open: () => ask(() => requestProtectedAction({ input: {}, kind: "openBillingPortal" })),
    pending,
  };
}

/** `resumes` for a plan that was canceled and whose paid month still runs. */
export function SubscribeBar({ resumes = false }: { resumes?: boolean }) {
  const t = useExtracted();
  const { ask, pending } = useProtectedAction();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          onClick={() => ask(() => requestProtectedAction({ input: {}, kind: "subscribeCompany" }))}
        >
          {resumes ? t("Keep subscription") : t("Subscribe")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

export function UpdatePaymentBar() {
  const t = useExtracted();
  const { open, pending } = usePortal();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={pending} onClick={open}>
          {t("Update payment")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

/** Both ask for the owner's passkey first. Canceling keeps the paid month. */
export function ManagePlan({ canCancel }: { canCancel: boolean }) {
  const t = useExtracted();
  const portal = usePortal();
  const { ask, pending } = useProtectedAction();

  return (
    <ListGroup>
      <ListRowButton aria-busy={portal.pending || undefined} onClick={portal.open}>
        <ListRowIcon>
          <CreditCardIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Card and invoices")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {canCancel && (
        <ListRowButton
          aria-busy={pending || undefined}
          onClick={() =>
            ask(() => requestProtectedAction({ input: {}, kind: "cancelCompanyPlan" }))
          }
        >
          <ListRowIcon>
            <CircleXIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Cancel subscription")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      )}
    </ListGroup>
  );
}
