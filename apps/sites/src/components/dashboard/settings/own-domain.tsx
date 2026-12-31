"use client";

import { checkDomainAction } from "@/lib/dashboard/settings-actions";
import { type OwnDomain } from "@zoonk/core/domains/connect";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { DomainField } from "@zoonk/learner-web/own-domain/domain-field";
import { DomainRow } from "@zoonk/learner-web/own-domain/domain-row";
import { DomainSteps } from "@zoonk/learner-web/own-domain/domain-steps";
import { useBrandAction } from "../use-brand-action";

const EXAMPLE = "learn.example.com";

export function ConnectDomain() {
  const { pending, run } = useBrandAction();

  return (
    <DomainField
      example={EXAMPLE}
      isBusy={pending}
      onConnect={(hostname) => run({ input: { hostname }, kind: "connectDomain" })}
    />
  );
}

export function CompanyDomain({ domain, slug }: { domain: OwnDomain; slug: string }) {
  const { pending, run } = useBrandAction();

  return (
    <>
      <ListGroup>
        <DomainRow
          domain={domain}
          isBusy={pending}
          onDisconnect={() => run({ input: { id: domain.id }, kind: "disconnectDomain" })}
          stays={`${slug}.zoonk.app`}
        />
      </ListGroup>
      {(domain.state === "waiting" || domain.state === "failing") && (
        <DomainSteps check={checkDomainAction} domain={domain} />
      )}
    </>
  );
}
