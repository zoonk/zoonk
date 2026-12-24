"use client";

import { type ClaimMethod } from "@/lib/claim-methods";
import { beginClaimAction, finishClaimAction, finishProvenClaimAction } from "@/lib/page-actions";
import { forgetPrivatePage } from "@/lib/private-page-hint";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { StepScreen } from "@zoonk/learn/company/step-screen";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { leaveAccount } from "@zoonk/learner-web/lib/logout";
import { Button } from "@zoonk/ui/components/button";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { CodeForm, breakAnywhere } from "./claim-code";
import { ClaimForm } from "./claim-form";
import { type Account, PageOwner } from "./claim-owner";
import { type Proof, ProofLines } from "./claim-proof";
import { type Refusal, useMethodNames, useRefusalText } from "./claim-words";
import { PageIsYours } from "./page-is-yours";

type Step =
  | { kind: "yours" }
  | { id: string; kind: "code" }
  | { kind: "disputed" }
  | { kind: "form" }
  | { kind: "proof"; proof: Proof };

/** The way they had picked, when this page still takes it. */
function getFirstMethod({
  chosen,
  emailAllowed,
}: {
  chosen: ClaimMethod | null;
  emailAllowed: boolean;
}): ClaimMethod {
  if (chosen && (emailAllowed || chosen !== "email")) {
    return chosen;
  }

  return emailAllowed ? "email" : "dns";
}

/** The claim as it goes: what's being proved, what stopped it, and the two requests it makes. */
function useClaim({
  account,
  initial,
  initialMethod,
  provenEmail,
  website,
}: {
  account: Account | null;
  initial: { name: string; slug: string };
  initialMethod: ClaimMethod;
  provenEmail: string | null;
  website: string;
}) {
  const [slug, setSlug] = useState(initial.slug);
  const [name, setName] = useState(initial.name);
  const [method, setMethod] = useState(initialMethod);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [proven, setProven] = useState(provenEmail);
  const [owner, setOwner] = useState(account);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();
  const login = useSignUpHref({ pathname: "/claim", query: { method, name, slug } });

  const email = proven ?? `${name.trim().toLowerCase()}@${website}`;
  const claim = { email: method === "email" ? email : undefined, method, slug };

  const showForm = () => {
    setRefusal(null);
    setStep({ kind: "form" });
  };

  const stop = (reason: Refusal) => {
    // Another address, or a moment later, may still work. Anything else needs proving again.
    if (!["changed", "failed", "lookalike", "reserved", "taken", "unrelated"].includes(reason)) {
      setProven(null);
    }

    if (reason === "hasOwner" || reason === "mailLimited") {
      setMethod("dns");
    }

    setRefusal(reason);
  };

  const ask = async (hasAccount: boolean) => {
    if (!hasAccount && method !== "email") {
      leave(login);
      return;
    }

    const { data } = await safeAsync(() => beginClaimAction(claim));

    if (data?.status === "signIn") {
      // The code we just mailed logs them in too, on the screen that takes it.
      leave(`${login}&code=${data.id}`);
    } else if (data?.status === "sent") {
      setStep({ id: data.id, kind: "code" });
    } else if (data?.status === "proof") {
      setStep({ kind: "proof", proof: data });
    } else if (data?.status === "yours") {
      leave(data.url);
    } else if (data?.status === "refused" || (data?.status === "mailLimited" && !hasAccount)) {
      // Their account logged out meanwhile, or strangers used up the codes for people without one.
      leave(login);
    } else {
      stop(data?.status ?? "failed");
    }
  };

  const begin = () => {
    setRefusal(null);
    startTransition(() => ask(owner !== null));
  };

  /** Logs this account out and starts over: the address they work at gets a code that logs it in. */
  const useAnotherAccount = () => {
    setRefusal(null);

    startTransition(async () => {
      const { data: left } = await safeAsync(leaveAccount);

      if (!left) {
        setRefusal("failed");
        return;
      }

      setOwner(null);
      setProven(null);
      setStep({ kind: "form" });
      await ask(false);
    });
  };

  /** Without a `proof`, the address they signed in with is the one that counts. */
  const finish = (proof?: { id: string; token: string }) => {
    setRefusal(null);

    startTransition(async () => {
      const { data } = await safeAsync(() =>
        proof ? finishClaimAction({ ...claim, ...proof }) : finishProvenClaimAction(slug),
      );

      if (data?.status === "claimed") {
        setStep({ kind: "yours" });
        await safeAsync(forgetPrivatePage);
        leave(data.url);
        return;
      }

      if (data?.status === "disputed") {
        setStep({ kind: "disputed" });
        return;
      }

      // A website is only ever found or not, so a refusal is the account's: it logged out meanwhile.
      if (data?.status === "refused" && method !== "email") {
        leave(login);
        return;
      }

      // Only the website can be looked at again as it is; a code or a line is spent, or never works.
      if (data && data.status !== "pending" && data.status !== "changed") {
        setStep({ kind: "form" });
      }

      stop(data?.status ?? "failed");
    });
  };

  return {
    begin,
    busy: asking || leaving,
    email,
    finish,
    method,
    name,
    /** Who the page goes to, when that isn't who the address already says. */
    owner: owner && (method !== "email" || owner.email !== email) ? owner : null,
    proven,
    refusal,
    setMethod: (next: ClaimMethod) => {
      setRefusal(null);
      setMethod(next);
    },
    setName,
    setSlug,
    showForm,
    slug,
    step,
    useAnotherAccount,
  };
}

/**
 * Taking over the page we made: a code to the person's own address at the company or, for someone
 * without one, a line on its website or domain. Whoever has no account makes one with that same code,
 * or first, and comes back to what they had filled in.
 */
export function ClaimClient({
  account,
  addresses,
  emailAllowed,
  hasOwner,
  initial,
  provenEmail,
  website,
}: {
  /** Who's logged in, and so who the page goes to. */
  account: Account | null;
  /** The names its page can have, which all come from its website. */
  addresses: string[];
  emailAllowed: boolean;
  /** Whoever takes over a page someone already runs keeps its address. */
  hasOwner: boolean;
  /** What they had filled in before signing in, or the address we kept for them. */
  initial: { method: ClaimMethod | null; name: string; slug: string };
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
  const error = refusal && <ChangeSaveError>{refusalText(refusal)}</ChangeSaveError>;
  const mark = <CompanyHomeLink />;

  const owner = claim.owner && (
    <PageOwner account={claim.owner} busy={busy} onChange={claim.useAnotherAccount} />
  );

  const back = (label: string) => (
    <Button className="mx-auto" onClick={claim.showForm} type="button" variant="ghost">
      {label}
    </Button>
  );

  if (step.kind === "yours") {
    return <PageIsYours />;
  }

  if (step.kind === "disputed") {
    return (
      <StepScreen
        mark={mark}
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
      </StepScreen>
    );
  }

  if (step.kind === "code") {
    return (
      <StepScreen mark={mark} title={t("Check your email")}>
        <p className="text-muted-foreground -mt-4 text-base">
          {t.rich("Enter the code we sent to <address>{email}</address>.", {
            address: breakAnywhere,
            email,
          })}
        </p>
        <CodeForm
          back={back(t("Change email"))}
          busy={busy}
          error={error}
          onCode={(token) => finish({ id: step.id, token })}
          owner={owner}
        />
      </StepScreen>
    );
  }

  if (step.kind === "proof" && method !== "email") {
    const { id, token } = step.proof;

    return (
      <StepScreen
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
        mark={mark}
        note={error}
        title={methodNames[method]}
      >
        <ProofLines method={method} proof={step.proof} />
        {owner}
        <div className="flex">{back(t("Use another way"))}</div>
      </StepScreen>
    );
  }

  return (
    <StepScreen
      mark={mark}
      title={t({
        description:
          "Title of the page where someone takes over the page we made for their company.",
        message: "Make this page yours",
      })}
    >
      <ClaimForm
        addresses={addresses}
        busy={busy}
        emailAllowed={emailAllowed}
        error={error}
        hasOwner={hasOwner}
        method={method}
        name={claim.name}
        onMethod={claim.setMethod}
        onName={claim.setName}
        onSlug={claim.setSlug}
        onSubmit={claim.proven ? () => finish() : claim.begin}
        owner={claim.proven && owner}
        proven={claim.proven}
        slug={claim.slug}
        website={website}
      />
    </StepScreen>
  );
}
