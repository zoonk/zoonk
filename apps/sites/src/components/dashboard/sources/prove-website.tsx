"use client";

import { CodeForm, breakAnywhere } from "@/components/claim-code";
import { EndedField, WebMethods } from "@/components/claim-form";
import { type Proof, ProofLines } from "@/components/claim-proof";
import { type Refusal, useRefusalText } from "@/components/claim-words";
import { type ClaimMethod } from "@/lib/claim-methods";
import {
  beginWebsiteProofAction,
  finishWebsiteProofAction,
} from "@/lib/dashboard/website-proof-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

type Step = { id: string; kind: "code" } | { kind: "form" } | { kind: "proof"; proof: Proof };

function useProof({ documentId, domain }: { documentId: string; domain: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<ClaimMethod>("email");
  const [name, setName] = useState("");
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [busy, startTransition] = useTransition();
  const email = `${name.trim().toLowerCase()}@${domain}`;
  const asked = { documentId, email: method === "email" ? email : undefined, method };

  function change(next: ClaimMethod) {
    setRefusal(null);
    setStep({ kind: "form" });
    setMethod(next);
  }

  function stop(reason: Refusal) {
    if (reason === "hasOwner" || reason === "mailLimited") {
      setMethod("dns");
    }

    setRefusal(reason);
  }

  function begin() {
    setRefusal(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => beginWebsiteProofAction(asked));

      if (data?.status === "sent") {
        setStep({ id: data.id, kind: "code" });
      } else if (data?.status === "proof") {
        setStep({ kind: "proof", proof: data });
      } else {
        stop(data?.status ?? "failed");
      }
    });
  }

  function finish(proof: { id: string; token: string }) {
    setRefusal(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => finishWebsiteProofAction({ ...asked, ...proof }));

      if (data?.status === "proved") {
        router.refresh();
        return;
      }

      // Only the website can be looked at again as it is; a code is spent.
      if (data && data.status !== "pending") {
        setStep({ kind: "form" });
      }

      stop(data?.status ?? "failed");
    });
  }

  return { begin, busy, change, email, finish, method, name, refusal, setName, step };
}

/** Shows that a website on another domain is the company's, as its first one was shown. */
export function ProveWebsite({ documentId, domain }: { documentId: string; domain: string }) {
  const t = useExtracted();
  const refusalText = useRefusalText(domain);
  const proof = useProof({ documentId, domain });
  const { busy, method, refusal, step } = proof;
  const byEmail = method === "email";

  const error = refusal && (
    <ChangeSaveError>
      {refusal === "hasOwner"
        ? t({
            description:
              "When a company adds a website that another company already showed is its own, so an email isn't enough.",
            message: "Another company uses this website. Show it’s yours on the website itself.",
          })
        : refusalText(refusal)}
    </ChangeSaveError>
  );

  if (step.kind === "code") {
    return (
      <div className="max-w-form flex flex-col gap-6">
        <p className="text-muted-foreground text-base">
          {t.rich("Enter the code we sent to <address>{email}</address>.", {
            address: breakAnywhere,
            email: proof.email,
          })}
        </p>
        <CodeForm
          back={
            <Button
              className="mx-auto"
              onClick={() => proof.change("email")}
              type="button"
              variant="ghost"
            >
              {t("Change email")}
            </Button>
          }
          busy={busy}
          error={error}
          onCode={(token) => proof.finish({ id: step.id, token })}
          owner={null}
        />
      </div>
    );
  }

  if (step.kind === "proof" && method !== "email") {
    const { id, token } = step.proof;

    return (
      <div className="max-w-form flex flex-col gap-6">
        <ProofLines method={method} proof={step.proof} />
        <div className="flex flex-col gap-3">
          <Button busy={busy} onClick={() => proof.finish({ id, token })} size="lg">
            {t({
              description: "Asks us to look on the person's website or domain now.",
              message: "Check now",
            })}
          </Button>
          {error}
          <Button
            className="mx-auto"
            onClick={() => proof.change(method)}
            type="button"
            variant="ghost"
          >
            {t("Use another way")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="max-w-form flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        proof.begin();
      }}
    >
      {byEmail ? (
        <EndedField
          end={`@${domain}`}
          label={t("Your email there")}
          onChange={(value) => proof.setName(value.replace(/@.*$/u, ""))}
          value={proof.name}
        />
      ) : (
        <WebMethods hideLabel method={method} onChange={proof.change} />
      )}
      <div className="flex flex-col gap-3">
        <EnterButton busy={busy} className="w-full" enter="host" size="lg" type="submit">
          {byEmail ? t("Send me a code") : t("Continue")}
        </EnterButton>
        {error}
        <Button
          className="mx-auto"
          onClick={() => proof.change(byEmail ? "dns" : "email")}
          type="button"
          variant="ghost"
        >
          {byEmail ? t("I don’t have that email") : t("Use my work email")}
        </Button>
      </div>
    </form>
  );
}
