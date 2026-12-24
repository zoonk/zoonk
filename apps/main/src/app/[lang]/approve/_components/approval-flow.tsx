"use client";

import { FirstPasskey } from "@/components/passkeys/first-passkey";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { needsCodeForPasskey } from "@zoonk/auth/passkeys/passkey-client";
import { sendEmailCode } from "@zoonk/core/auth/hooks/use-email-code";
import { decideWithPasskey } from "@zoonk/review/decide-with-passkey";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type ApprovalProblem, type ApprovalResult } from "./approval-result";

type Notice = ApprovalProblem | "codeNotSent" | "codeTooSoon" | "notSigned";

function useNotices(): Record<Notice, string> {
  const t = useExtracted("approve");

  return {
    addressRefused: t("This address can’t be used. Try another."),
    addressTaken: t("Someone else goes by this name. Try another."),
    addressesFull: t("This page has too many addresses. Write to hello@zoonk.com for another."),
    alreadyMember: t({
      description: "Why someone can't be invited. One person, whose gender we don't know.",
      message: "They’re already on the team.",
    }),
    alreadySubscribed: t("You’re already subscribed."),
    approvalRefused: t("That passkey wasn’t accepted. Use one of your own."),
    changed: t("This changed since you opened the page. Read it again, then confirm."),
    codeNotSent: t("We couldn’t send a code. Try again."),
    codeTooSoon: t("Wait a minute, then ask for a new code."),
    failed: t("That didn’t work. Try again."),
    forbidden: t("Your role on the team can’t approve this."),
    gone: t("There’s nothing left to approve here."),
    languageAdded: t("Your page is already in this language."),
    lastOwner: t("Make someone else an owner first."),
    notSigned: t("Your passkey didn’t confirm, so nothing changed. Try again."),
    subscriptionNeeded: t("Your company needs a subscription to publish changes."),
    tooManyAddresses: t("Too many tries. Try again in a while."),
    unauthorized: t("You’ve been logged out. Reload this page to log in."),
    unavailable: t("Subscribing isn’t open yet. Try again soon."),
  };
}

/** A long review leaves the page scrolled far down, past the short step that takes its place. */
function showFromTop(node: HTMLElement | null) {
  if (node) {
    globalThis.scrollTo({ top: 0 });
  }
}

function StepTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="text-title" ref={showFromTop}>
      {children}
    </h1>
  );
}

/**
 * What the person reads, then their passkey. Without one, confirming first sets it up, and brings
 * them back to what they were reading.
 */
export function ApprovalFlow({
  cancelHref,
  cancelLabel,
  children,
  decide,
  hasPasskey,
  person,
}: {
  cancelHref: string;
  /** "Cancel" unless given. */
  cancelLabel?: string;
  children: React.ReactNode;
  decide: (approval?: PasskeyAssertion) => Promise<ApprovalResult>;
  hasPasskey: boolean;
  person: { email: string; image?: string | null; name: string };
}) {
  const t = useExtracted("approve");
  const router = useRouter();
  const notices = useNotices();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [setup, setSetup] = useState<{ needsCode: boolean } | null>(null);
  const [canSign, setCanSign] = useState(hasPasskey);
  const { leave, leaving } = useLeavePage();
  const [isPending, startTransition] = useTransition();

  const setUp = async () => {
    if (!(await needsCodeForPasskey())) {
      setSetup({ needsCode: false });
      return;
    }

    const sent = await sendEmailCode(person.email);

    if (sent === "sent") {
      setSetup({ needsCode: true });
    } else {
      setNotice(sent === "rateLimited" ? "codeTooSoon" : "codeNotSent");
    }
  };

  const settle = async (result: ApprovalResult | "notSigned") => {
    if (result === "notSigned") {
      setNotice(result);
    } else if (result.status === "done") {
      leave(result.returnTo);
    } else if (result.status === "partly") {
      router.refresh();
    } else if (result.status === "problem") {
      setNotice(result.problem);

      if (result.problem === "changed") {
        router.refresh();
      }
    } else {
      setCanSign(false);
      await setUp();
    }
  };

  const ask = async () => {
    if (!canSign) {
      await setUp();
      return;
    }

    const result = await decideWithPasskey({ decide, start: () => decide() });

    if (result) {
      await settle(result);
    }
  };

  const confirm = () => {
    setNotice(null);

    startTransition(async () => {
      const { error } = await safeAsync(ask);

      if (error) {
        setNotice("failed");
      }
    });
  };

  if (setup) {
    return (
      <div className="mx-auto w-full max-w-sm">
        <FirstPasskey
          needsCode={setup.needsCode}
          onAdded={() => {
            setCanSign(true);
            setSetup(null);
          }}
          onCancel={() => setSetup(null)}
          person={person}
          title={StepTitle}
        />
      </div>
    );
  }

  return (
    <>
      {children}
      <div className="flex flex-col gap-2">
        {notice && (
          <p className="text-destructive-text pb-2 text-sm" role="alert">
            {notices[notice]}
          </p>
        )}
        <Button
          busy={isPending || leaving}
          icon={<KeyRoundIcon aria-hidden="true" />}
          onClick={confirm}
          size="lg"
          type="button"
        >
          {t("Confirm with passkey")}
        </Button>
        <PendingLink className={buttonVariants({ size: "lg", variant: "ghost" })} href={cancelHref}>
          {cancelLabel ?? t("Cancel")}
        </PendingLink>
      </div>
    </>
  );
}
