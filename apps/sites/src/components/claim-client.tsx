"use client";

import { type ClaimMethod, getFirstMethod } from "@/lib/claim-methods";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { CodeForm, SendCode, breakAnywhere, useTypedCode } from "./claim-code";
import { ClaimForm } from "./claim-form";
import { type Account, PageOwner } from "./claim-owner";
import { ProofLines } from "./claim-proof";
import { useMethodNames, useRefusalText } from "./claim-words";
import { PageIsYours } from "./page-is-yours";
import { SetupScreen } from "./setup/setup-screen";
import { useClaim } from "./use-claim";

/** Two people showed the page is theirs, so we look at it by hand. */
function DisputedClaim() {
  const t = useExtracted();

  return (
    <SetupScreen
      step="owner"
      title={t({
        description:
          "Title when a second person proves a company's page is theirs, and it already has people or content. We decide by hand.",
        message: "Someone else already runs this page",
      })}
    >
      <p className="text-muted-foreground text-base text-pretty">
        {t({
          description:
            "Under “Someone else already runs this page”, after a second person proved that it's theirs.",
          message: "We’re checking whose it is. We’ll email you.",
        })}
      </p>
    </SetupScreen>
  );
}

/**
 * Showing that a company is theirs: a code to the person's own address there or, for someone without
 * one, a line on its website or domain. Whoever has no account makes one with that same code, or
 * first, and comes back to what they had filled in.
 */
export function ClaimClient({
  account,
  emailAllowed,
  hasOwner,
  initial,
  provenEmail,
  website,
}: {
  /** Who's logged in, and so who the page goes to. */
  account: Account | null;
  emailAllowed: boolean;
  /** Someone already runs the page, so there's no step before this one. */
  hasOwner: boolean;
  /** What they had filled in before signing in. */
  initial: { method: ClaimMethod | null; name: string };
  /** The work address they signed in with just now, which leaves nothing more to prove. */
  provenEmail: string | null;
  website: string;
}) {
  const t = useExtracted();
  const refusalText = useRefusalText(website);
  const methodNames = useMethodNames();

  const claim = useClaim({
    account,
    initial,
    initialMethod: getFirstMethod({ chosen: initial.method, emailAllowed }),
    provenEmail,
    website,
  });

  const { busy, email, finish, method, refusal, step } = claim;
  const typed = useTypedCode(step.kind === "code" ? step.id : null);
  const error = refusal && <ChangeSaveError>{refusalText(refusal)}</ChangeSaveError>;
  const formId = useId();

  const ownWebsite = t("Show it’s your website");

  const owner = claim.owner && (
    <PageOwner account={claim.owner} busy={busy} onChange={claim.useAnotherAccount} />
  );

  if (step.kind === "yours") {
    return <PageIsYours href={step.href} />;
  }

  if (step.kind === "disputed") {
    return <DisputedClaim />;
  }

  if (step.kind === "code") {
    return (
      <SetupScreen
        actions={
          <SendCode busy={busy} className="grow lg:grow-0" code={typed.code} form={formId} />
        }
        back={claim.showForm}
        line={t.rich("Enter the code we sent to <address>{email}</address>.", {
          address: breakAnywhere,
          email,
        })}
        note={error}
        step="owner"
        title={t("Check your email")}
      >
        <CodeForm
          busy={busy}
          id={formId}
          {...typed}
          onCode={(token) => finish({ id: step.id, token })}
        >
          {owner}
        </CodeForm>
      </SetupScreen>
    );
  }

  if (step.kind === "proof" && method !== "email") {
    const { id, token } = step.proof;

    return (
      <SetupScreen
        actions={
          <EnterButton
            busy={busy}
            className="grow lg:grow-0"
            onClick={() => finish({ id, token })}
            size="lg"
          >
            {t({
              description: "Asks us to look on the person's website or domain now.",
              message: "Check now",
            })}
          </EnterButton>
        }
        back={claim.showForm}
        note={error}
        step="owner"
        title={methodNames[method]}
      >
        <ProofLines method={method} proof={step.proof} />
        {owner}
      </SetupScreen>
    );
  }

  const { proven } = claim;
  const next = method === "email" ? t("Send me a code") : t("Continue");

  return (
    <SetupScreen
      actions={
        <EnterButton
          busy={busy}
          className="grow lg:grow-0"
          enter="host"
          form={formId}
          size="lg"
          type="submit"
        >
          {proven ? t("Make it yours") : next}
        </EnterButton>
      }
      back={hasOwner ? undefined : "/"}
      line={
        method === "email" && !proven
          ? t({
              description:
                "Under “Where should we save it?”, over the box for a work email. {domain} is like “acme.com”: an email there shows the company is theirs.",
              message: "Use your @{domain} email to show it’s yours.",
              values: { domain: website },
            })
          : website
      }
      note={error}
      step="owner"
      title={
        method === "email"
          ? t({
              description:
                "Title over the box for a work email, after someone said yes to “Is this you?”. “It” is what we just found out about their company.",
              message: "Where should we save it?",
            })
          : ownWebsite
      }
    >
      <ClaimForm
        busy={busy}
        emailAllowed={emailAllowed}
        id={formId}
        method={method}
        name={claim.name}
        onMethod={claim.setMethod}
        onName={claim.setName}
        onSubmit={proven ? () => finish() : claim.begin}
        owner={proven && owner}
        proven={proven}
        website={website}
      />
    </SetupScreen>
  );
}
