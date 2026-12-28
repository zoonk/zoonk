"use client";

import { type OwnDomain } from "@zoonk/core/domains/connect";
import { DomainField } from "@zoonk/learner-web/own-domain/domain-field";
import { DomainRow } from "@zoonk/learner-web/own-domain/domain-row";
import { DomainSteps } from "@zoonk/learner-web/own-domain/domain-steps";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { checkDomainAction, connectDomainAction, disconnectDomainAction } from "./actions";

const EXAMPLE = "yourname.com";

export function ConnectOwnDomain() {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();

  function toProblem(status: string | undefined): string {
    if (status === "invalid") {
      return t("This address can’t be used. Try another.");
    }

    return status === "taken"
      ? t("Another page already uses this address.")
      : t("That didn’t work. Try again.");
  }

  return (
    <DomainField
      example={EXAMPLE}
      isBusy={isPending}
      onConnect={(hostname) => {
        startTransition(async () => {
          const { data } = await safeAsync(() => connectDomainAction(hostname));

          if (data?.status !== "added") {
            showErrorToast(toProblem(data?.status));
          }
        });
      }}
    />
  );
}

export function OwnDomainClient({ domain, stays }: { domain: OwnDomain; stays: string }) {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <DomainRow
        domain={domain}
        isBusy={isPending}
        onDisconnect={() => {
          startTransition(async () => {
            const { data } = await safeAsync(() => disconnectDomainAction(domain.id));

            if (data?.status !== "done") {
              showErrorToast(t("That didn’t work. Try again."));
            }
          });
        }}
        stays={stays}
      />
      {(domain.state === "waiting" || domain.state === "failing") && (
        <DomainSteps check={checkDomainAction} domain={domain} />
      )}
    </>
  );
}
