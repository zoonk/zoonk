"use client";

import { type ClaimMethod } from "@/lib/claim-methods";
import { beginClaimAction, finishClaimAction } from "@/lib/page-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { StepScreen } from "@zoonk/learn/company/step-screen";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { Button } from "@zoonk/ui/components/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@zoonk/ui/components/input-otp";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ClaimForm } from "./claim-form";
import { type Proof, ProofLines } from "./claim-proof";
import { type Refusal, useMethodNames, useRefusalText } from "./claim-words";

type Step =
  | { id: string; kind: "code" }
  | { kind: "disputed" }
  | { kind: "form" }
  | { kind: "proof"; proof: Proof };

const CODE_LENGTH = 8;
const CODE_PLACES = Array.from({ length: CODE_LENGTH }, (_, index) => index);

function breakAnywhere(address: React.ReactNode) {
  return <span className="wrap-anywhere">{address}</span>;
}

function CodeForm({
  back,
  busy,
  error,
  onCode,
}: {
  back: React.ReactNode;
  busy: boolean;
  error: React.ReactNode;
  onCode: (code: string) => void;
}) {
  const t = useExtracted();
  const [code, setCode] = useState("");

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onCode(code);
      }}
    >
      <InputOTP
        aria-label={t("Code from the email")}
        autoFocus
        inputMode="numeric"
        maxLength={CODE_LENGTH}
        onChange={setCode}
        onComplete={onCode}
        readOnly={busy}
        value={code}
      >
        <InputOTPGroup>
          {CODE_PLACES.map((index) => (
            <InputOTPSlot index={index} key={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <EnterButton
        busy={busy}
        className="w-full"
        disabled={code.length !== CODE_LENGTH}
        enter="host"
        size="lg"
        type="submit"
      >
        {t("Continue")}
      </EnterButton>
      {error}
      {back}
    </form>
  );
}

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
  hasAccount,
  initial,
  initialMethod,
  website,
}: {
  hasAccount: boolean;
  initial: { name: string; slug: string };
  initialMethod: ClaimMethod;
  website: string;
}) {
  const [slug, setSlug] = useState(initial.slug);
  const [name, setName] = useState(initial.name);
  const [method, setMethod] = useState(initialMethod);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();
  const login = useSignUpHref({ pathname: "/claim", query: { method, name, slug } });

  const email = `${name.trim()}@${website}`;
  const claim = { email: method === "email" ? email : undefined, method, slug };

  const showForm = () => {
    setRefusal(null);
    setStep({ kind: "form" });
  };

  const begin = () => {
    if (!hasAccount) {
      leave(login);
      return;
    }

    setRefusal(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => beginClaimAction(claim));

      if (data?.status === "sent") {
        setStep({ id: data.id, kind: "code" });
      } else if (data?.status === "proof") {
        setStep({ kind: "proof", proof: data });
      } else if (data?.status === "yours") {
        leave(data.url);
      } else {
        if (data?.status === "hasOwner" || data?.status === "mailLimited") {
          setMethod("dns");
        }

        setRefusal(data?.status ?? "failed");
      }
    });
  };

  const finish = (proof: { id: string; token: string }) => {
    setRefusal(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => finishClaimAction({ ...claim, ...proof }));

      if (data?.status === "claimed") {
        leave(data.url);
        return;
      }

      if (data?.status === "disputed") {
        setStep({ kind: "disputed" });
        return;
      }

      // A code works once, so what follows a wrong one is a new code.
      if (method === "email" && data?.status === "refused") {
        setStep({ kind: "form" });
      }

      setRefusal(data?.status ?? "failed");
    });
  };

  return {
    begin,
    busy: asking || leaving,
    email,
    finish,
    method,
    name,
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
  };
}

/**
 * Taking over the page we made: a code to the person's own address at the company or, for someone
 * without one, a line on its website or domain. Whoever has no account makes one first, and comes
 * back to what they had filled in.
 */
export function ClaimClient({
  addresses,
  emailAllowed,
  hasAccount,
  hasOwner,
  initial,
  website,
}: {
  /** The names its page can have, which all come from its website. */
  addresses: string[];
  emailAllowed: boolean;
  hasAccount: boolean;
  /** Whoever takes over a page someone already runs keeps its address. */
  hasOwner: boolean;
  /** What they had filled in before signing in, or the address we kept for them. */
  initial: { method: ClaimMethod | null; name: string; slug: string };
  website: string;
}) {
  const t = useExtracted();
  const refusalText = useRefusalText(website);
  const methodNames = useMethodNames();

  const claim = useClaim({
    hasAccount,
    initial,
    initialMethod: getFirstMethod({ chosen: initial.method, emailAllowed }),
    website,
  });

  const { busy, email, finish, method, refusal, step } = claim;
  const error = refusal && <ChangeSaveError>{refusalText(refusal)}</ChangeSaveError>;
  const mark = <CompanyHomeLink />;

  const back = (label: string) => (
    <Button className="mx-auto" onClick={claim.showForm} type="button" variant="ghost">
      {label}
    </Button>
  );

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
        onSubmit={claim.begin}
        slug={claim.slug}
        website={website}
      />
    </StepScreen>
  );
}
