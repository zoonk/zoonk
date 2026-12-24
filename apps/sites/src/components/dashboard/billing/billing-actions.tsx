"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { closeToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { CircleXIcon, CreditCardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useBrandAction } from "../use-brand-action";

/** What "Cancel subscription" said, which stops being true once they keep it. */
let canceledToast = "";

/** Stripe's own page for the card, the billing details and past invoices. */
function usePortal() {
  const { pending, run } = useBrandAction();
  return { open: () => run({ input: {}, kind: "openBillingPortal" }), pending };
}

/**
 * One press opens Stripe's page, which is where they confirm. `resumes` for a plan that was canceled
 * and whose paid month still runs: the press turns it back on.
 */
export function SubscribeBar({ resumes = false }: { resumes?: boolean }) {
  const t = useExtracted();
  const { pending, run } = useBrandAction();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          onClick={() => {
            closeToast(canceledToast);
            run({ input: {}, kind: resumes ? "resumeCompanyPlan" : "subscribeCompany" });
          }}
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

/** Canceling keeps the paid month, and "Keep subscription" takes its place to undo it. */
export function ManagePlan({ canCancel }: { canCancel: boolean }) {
  const t = useExtracted();
  const portal = usePortal();
  const { pending, run } = useBrandAction();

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
            run(
              { input: {}, kind: "cancelCompanyPlan" },
              {
                onDone: () => {
                  canceledToast = showSuccessToast(t("Subscription canceled"));
                },
              },
            )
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
