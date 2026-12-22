"use client";

import { openPortalAction, requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { CircleXIcon, CreditCardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useProtectedAction } from "../use-protected-action";

/** Stripe's own page for the card, the billing details and past invoices. */
function usePortal() {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  function open() {
    startTransition(async () => {
      const { data } = await safeAsync(openPortalAction);

      if (data?.status === "ready") {
        globalThis.location.assign(data.url);
      } else {
        showErrorToast(t("That didn’t work. Try again."));
      }
    });
  }

  return { open, pending };
}

export function SubscribeBar() {
  const t = useExtracted();
  const { ask, pending } = useProtectedAction();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          onClick={() => ask(() => requestProtectedAction({ input: {}, kind: "subscribeCompany" }))}
        >
          {t("Subscribe")}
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

/** Canceling keeps the paid month, and asks for the owner's passkey first. */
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
