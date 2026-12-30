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
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { InputError } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { QuietAction } from "@zoonk/ui/components/quiet-action";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { KeyRoundIcon, MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { refreshPasskeysAction } from "./refresh-passkeys-action";

type Person = { email: string; image?: string | null; name: string };

/** The page's or the sheet's own title, body and bar, which holds Cancel, then the main action. */
export type PasskeyStepParts = {
  Actions: React.ComponentType<{ children: React.ReactNode; note?: React.ReactNode }>;
  Content: React.ComponentType<{ children: React.ReactNode }>;
  Title: React.ComponentType<{ children: React.ReactNode }>;
};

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
  parts: { Actions, Content, Title },
}: {
  email: string;
  onCancel: () => void;
  onSignedIn: () => void;
  parts: PasskeyStepParts;
}) {
  const t = useExtracted("passkeys");
  const words = useCodeWords();
  const statusId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const code = useEmailCode({ codeLength: CODE_LENGTH, email, onSignedIn });
  const message = words.sending[code.sending] ?? words.checking[code.status];

  return (
    <form className="contents" onSubmit={code.handleSubmit} ref={formRef}>
      <Content>
        <div className="flex flex-col gap-3">
          <MailIcon aria-hidden="true" className="size-5" />
          <div className="flex flex-col gap-2">
            <Title>{t("Check your email")}</Title>
            <p className="wrap-anywhere">{t("Enter the code we sent to {email}.", { email })}</p>
          </div>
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
          {!code.isCodeGone && (
            <Button
              aria-disabled={!code.canSend || undefined}
              className="self-start"
              edge="start"
              onClick={code.canSend ? code.sendNewCode : undefined}
              type="button"
              variant="ghost"
            >
              <BusyContent>{t("Send again")}</BusyContent>
            </Button>
          )}
        </div>
      </Content>

      <Actions>
        <QuietAction onClick={onCancel} type="button">
          {t("Cancel")}
        </QuietAction>
        {code.isCodeGone ? (
          <EnterButton
            autoFocus
            busy={code.isSending}
            key="resend"
            onClick={code.sendNewCode}
            size="xl"
            type="button"
          >
            {t("Send a new code")}
          </EnterButton>
        ) : (
          <EnterButton
            busy={code.isChecking}
            disabled={!code.canSubmit}
            enter="host"
            key="verify"
            size="xl"
            type="submit"
          >
            {t("Verify")}
          </EnterButton>
        )}
      </Actions>
    </form>
  );
}

function CreatePasskey({
  onAdded,
  onCancel,
  onCodeSent,
  parts: { Actions, Content, Title },
  person,
  use,
}: {
  onAdded: () => void;
  onCancel: () => void;
  onCodeSent: () => void;
  parts: PasskeyStepParts;
  person: Person;
  use: React.ReactNode;
}) {
  const t = useExtracted("passkeys");
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const create = () => {
    setProblem(null);

    startTransition(async () => {
      const { data: added } = await safeAsync(() => untilNavigation(addPasskey()));

      if (added === LEFT || added === "cancelled") {
        return;
      }

      if (added === "added") {
        await safeAsync(refreshPasskeysAction);
        onAdded();
      } else if (added === "codeNeeded") {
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
          added === "outdated"
            ? t("Update this browser to add a passkey.")
            : t("That didn’t work. Try again."),
        );
      }
    });
  };

  return (
    <>
      <Content>
        <div className="flex flex-col gap-3">
          <KeyRoundIcon aria-hidden="true" className="size-5" />
          <div className="flex flex-col gap-2">
            <Title>{t("Set up a passkey")}</Title>
            <p>{use}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <PersonAvatar person={person} size="default" />
          <p className="min-w-0 text-sm wrap-anywhere">
            <span className="block font-medium">{person.name}</span>
            <span className="text-muted-foreground block">{person.email}</span>
          </p>
        </div>
      </Content>

      <Actions note={problem && <InputError role="alert">{problem}</InputError>}>
        <QuietAction onClick={onCancel} type="button">
          {t("Cancel")}
        </QuietAction>
        <EnterButton autoFocus busy={isPending} onClick={create} size="xl" type="button">
          {t("Create passkey")}
        </EnterButton>
      </Actions>
    </>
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
  parts,
  person,
  use,
}: {
  needsCode?: boolean;
  onAdded: () => void;
  onCancel: () => void;
  parts: PasskeyStepParts;
  person: Person;
  /** What the passkey will do for them. */
  use: React.ReactNode;
}) {
  const [hasCode, setHasCode] = useState(!needsCode);

  return hasCode ? (
    <CreatePasskey
      onAdded={onAdded}
      onCancel={onCancel}
      onCodeSent={() => setHasCode(false)}
      parts={parts}
      person={person}
      use={use}
    />
  ) : (
    <PasskeyEmailCode
      email={person.email}
      onCancel={onCancel}
      onSignedIn={() => setHasCode(true)}
      parts={parts}
    />
  );
}
