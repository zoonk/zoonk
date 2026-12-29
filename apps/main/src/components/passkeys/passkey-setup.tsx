"use client";

import { addPasskey } from "@zoonk/auth/passkeys/passkey-client";
import {
  type EmailCodeSending,
  type EmailCodeStatus,
  sendEmailCode,
  useEmailCode,
} from "@zoonk/core/auth/hooks/use-email-code";
import { BusyContent, Button } from "@zoonk/ui/components/button";
import { CODE_LENGTH, CodeInput } from "@zoonk/ui/components/code-input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { KeyRoundIcon, MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { refreshPasskeysAction } from "./refresh-passkeys-action";

type Person = { email: string; image?: string | null; name: string };

/** Drawn as the page's or the sheet's own title. */
type Title = React.ComponentType<{ children: React.ReactNode }>;

function useCodeWords() {
  const t = useExtracted("passkeys");

  const sending: Record<EmailCodeSending, string | null> = {
    failed: t("We couldn’t send a code. Try again."),
    idle: null,
    rateLimited: t("Wait a minute, then ask for a new code."),
    sending: null,
    sent: t("We emailed you again."),
  };

  const checking: Record<EmailCodeStatus, string | null> = {
    disposableEmail: t("That didn’t work. Try again."),
    error: t("That didn’t work. Try again."),
    expired: t("This code expired."),
    idle: null,
    pending: null,
    rateLimited: t("Too many tries. Try again in a minute."),
    tooManyAttempts: t("Too many wrong tries."),
    wrongCode: t("That code isn’t right. Try again."),
  };

  return { checking, sending };
}

/** Entering the code already on its way to `email`, which logs in again and proves it's them. */
export function PasskeyEmailCode({
  email,
  onCancel,
  onSignedIn,
  title: StepTitle,
}: {
  email: string;
  onCancel: () => void;
  onSignedIn: () => void;
  title: Title;
}) {
  const t = useExtracted("passkeys");
  const words = useCodeWords();
  const statusId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const code = useEmailCode({ codeLength: CODE_LENGTH, email, onSignedIn });
  const message = words.sending[code.sending] ?? words.checking[code.status];

  return (
    <form className="flex flex-col gap-6" onSubmit={code.handleSubmit} ref={formRef}>
      <div className="flex flex-col gap-3">
        <MailIcon aria-hidden="true" className="size-5" />
        <StepTitle>{t("Check your email")}</StepTitle>
        <p className="wrap-anywhere">{t("Enter the code we sent to {email}.", { email })}</p>
      </div>

      <div className="flex flex-col gap-2">
        <CodeInput
          aria-describedby={statusId}
          aria-label={t("Code from the email")}
          autoFocus
          disabled={code.isCodeGone}
          invalid={code.isInvalid}
          key={code.codeRound}
          onChange={code.setCode}
          onComplete={() => formRef.current?.requestSubmit()}
        />
        <p
          className={
            code.sending === "sent"
              ? "text-muted-foreground text-sm"
              : "text-destructive-text text-sm"
          }
          id={statusId}
          role="status"
        >
          {message}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {code.isCodeGone ? (
          <Button
            autoFocus
            busy={code.isSending}
            onClick={code.sendNewCode}
            size="lg"
            type="button"
          >
            {t("Send a new code")}
          </Button>
        ) : (
          <>
            <Button busy={code.isChecking} disabled={!code.canSubmit} size="lg" type="submit">
              {t("Verify")}
            </Button>
            <Button
              aria-disabled={!code.canSend || undefined}
              onClick={code.canSend ? code.sendNewCode : undefined}
              size="lg"
              type="button"
              variant="ghost"
            >
              <BusyContent>{t("Send again")}</BusyContent>
            </Button>
          </>
        )}
        <Button onClick={onCancel} size="lg" type="button" variant="ghost">
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}

function CreatePasskey({
  onAdded,
  onCancel,
  onCodeSent,
  person,
  title: StepTitle,
  use,
}: {
  onAdded: () => void;
  onCancel: () => void;
  onCodeSent: () => void;
  person: Person;
  title: Title;
  use: React.ReactNode;
}) {
  const t = useExtracted("passkeys");
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const create = () => {
    setProblem(null);

    startTransition(async () => {
      const { data: added } = await safeAsync(() => untilNavigation(addPasskey()));

      if (added === LEFT || (added && added.status === "cancelled")) {
        return;
      }

      if (added?.status === "added") {
        await safeAsync(refreshPasskeysAction);
        onAdded();
      } else if (added?.status === "codeNeeded") {
        const { data: sent } = await safeAsync(() => sendEmailCode(person.email));

        if (sent === "sent") {
          onCodeSent();
        } else {
          setProblem(
            sent === "rateLimited"
              ? t("Wait a minute, then try again.")
              : t("We couldn’t send a code. Try again."),
          );
        }
      } else {
        setProblem(
          added?.status === "outdated"
            ? t("Update this browser to add a passkey.")
            : t("That didn’t work. Try again."),
        );
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <KeyRoundIcon aria-hidden="true" className="size-5" />
        <StepTitle>{t("Set up a passkey")}</StepTitle>
      </div>

      <div className="flex items-center gap-3">
        <PersonAvatar person={person} size="default" />
        <p className="min-w-0 text-sm wrap-anywhere">
          <span className="block font-medium">{person.name}</span>
          <span className="text-muted-foreground block">{person.email}</span>
        </p>
      </div>

      <p>{use}</p>

      <div className="flex flex-col gap-2">
        <Button autoFocus busy={isPending} onClick={create} size="lg" type="button">
          {t("Create passkey")}
        </Button>
        <Button onClick={onCancel} size="lg" type="button" variant="ghost">
          {t("Cancel")}
        </Button>
        {problem && (
          <p className="text-destructive-text text-sm" role="alert">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Adding a passkey a code confirms: the code already on its way to their email, then the passkey
 * itself. Whoever opens this sends the code first (`sendEmailCode`), from the person's own press,
 * unless they just logged in with one (`needsCodeForPasskey`).
 */
export function PasskeySetup({
  needsCode = true,
  onAdded,
  onCancel,
  person,
  title,
  use,
}: {
  needsCode?: boolean;
  onAdded: () => void;
  onCancel: () => void;
  person: Person;
  title: Title;
  /** What the passkey will do for them. */
  use: React.ReactNode;
}) {
  const [hasCode, setHasCode] = useState(!needsCode);

  return hasCode ? (
    <CreatePasskey
      onAdded={onAdded}
      onCancel={onCancel}
      onCodeSent={() => setHasCode(false)}
      person={person}
      title={title}
      use={use}
    />
  ) : (
    <PasskeyEmailCode
      email={person.email}
      onCancel={onCancel}
      onSignedIn={() => setHasCode(true)}
      title={title}
    />
  );
}
