"use client";

import { AccountActions, AccountContent } from "@/components/account/account-frame";
import { PasskeySetup, type PasskeyStepParts } from "@/components/passkeys/passkey-setup";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { needsCodeForPasskey } from "@zoonk/auth/passkeys/passkey-client";
import { sendEmailCode } from "@zoonk/core/auth/hooks/use-email-code";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { decideWithPasskey } from "@zoonk/review/decide-with-passkey";
import { InputError } from "@zoonk/ui/components/input";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { unstable_rethrow, useRouter } from "next/navigation";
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
    codeTooSoon: t("Wait a minute, then try again."),
    domainTaken: t("Another page already uses this address."),
    failed: t("That didn’t work. Try again."),
    forbidden: t("Your role on the team can’t approve this."),
    gone: t("There’s nothing left to approve here."),
    languageAdded: t("Your page is already in this language."),
    lastOwner: t("Make someone else an owner first."),
    notSigned: t("Your passkey didn’t confirm, so nothing changed. Try again."),
    subscriptionNeeded: t("Your company needs a subscription to publish changes."),
    tooManyAddresses: t("Too many tries. Try again in a while."),
    unauthorized: t("You’ve been logged out. Reload this page to log in."),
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

const PAGE_PARTS: PasskeyStepParts = {
  Actions: AccountActions,
  Content: AccountContent,
  Title: StepTitle,
};

/**
 * What the person reads, then their passkey. Without one, confirming first sets it up, and brings
 * them back to what they were reading.
 */
export function ApprovalFlow({
  cancelHref,
  children,
  decide,
  hasPasskey,
  person,
}: {
  cancelHref: string;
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

      // Approved: the action opens the page they came from.
      unstable_rethrow(error);

      if (error) {
        setNotice("failed");
      }
    });
  };

  if (setup) {
    return (
      <PasskeySetup
        needsCode={setup.needsCode}
        onAdded={() => {
          setCanSign(true);
          setSetup(null);
        }}
        onCancel={() => setSetup(null)}
        parts={PAGE_PARTS}
        person={person}
        use={t("You’ll use it on zoonk.com to approve changes.")}
      />
    );
  }

  return (
    <>
      <AccountContent>{children}</AccountContent>
      <AccountActions note={notice && <InputError role="alert">{notices[notice]}</InputError>}>
        <PendingLink className={QUIET_ACTION_LINK_CLASS} href={cancelHref}>
          {t("Cancel")}
        </PendingLink>
        <EnterButton busy={isPending} enter="off" onClick={confirm} type="button">
          {t("Confirm with passkey")}
        </EnterButton>
      </AccountActions>
    </>
  );
}
