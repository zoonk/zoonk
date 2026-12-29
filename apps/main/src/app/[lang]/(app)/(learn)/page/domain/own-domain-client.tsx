"use client";

import { type OwnDomain } from "@zoonk/core/domains/connect";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { DomainField } from "@zoonk/learner-web/own-domain/domain-field";
import { DomainRow } from "@zoonk/learner-web/own-domain/domain-row";
import { DomainSteps } from "@zoonk/learner-web/own-domain/domain-steps";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { checkDomainAction, connectDomainAction, disconnectDomainAction } from "./actions";

function ConnectOwnDomain() {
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
      example={t({
        description:
          "In the empty field for a web address of somebody's own: an example, with “your name” as one word without accents.",
        message: "yourname.com",
      })}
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

/** The address they always have, which stays whatever happens to a domain of their own. */
function ZoonkAddress({ label }: { label: string }) {
  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <DoneMark />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="wrap-anywhere">{label}</ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

/** `site`: none for a username that can't be an address. `stays`: what's left without the domain. */
export function OwnAddresses({
  domain,
  site,
  stays,
}: {
  domain: OwnDomain | null;
  site: string | undefined;
  stays: string;
}) {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();

  function disconnect(id: string) {
    startTransition(async () => {
      const { data } = await safeAsync(() => disconnectDomainAction(id));

      if (data?.status !== "done") {
        showErrorToast(t("That didn’t work. Try again."));
      }
    });
  }

  return (
    <>
      <ListGroup>
        {site && <ZoonkAddress label={site} />}
        {domain && (
          <DomainRow
            domain={domain}
            isBusy={isPending}
            onDisconnect={() => disconnect(domain.id)}
            stays={stays}
          />
        )}
      </ListGroup>
      {!domain && <ConnectOwnDomain />}
      {(domain?.state === "waiting" || domain?.state === "failing") && (
        <DomainSteps check={checkDomainAction} domain={domain} />
      )}
    </>
  );
}
