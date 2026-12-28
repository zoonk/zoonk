"use client";

import { askSecondStepAction, passSecondStepAction } from "@/lib/second-step-actions";
import { type PasskeyApprovalOptions } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { CodeBoxes, type CodeProblem, useCodeProblems } from "../family/family-code";

/** What we're asking for. `failed`: the question itself didn't come. */
type Asked =
  | { email: string; round: number; status: "code" }
  | { options: PasskeyApprovalOptions; status: "passkey" }
  | { status: "failed" | "loading" | "tooMany" };

async function ask(byEmail: boolean): Promise<Asked> {
  const { data } = await safeAsync(() => askSecondStepAction(byEmail));

  if (data?.status === "code") {
    return { email: data.email, round: Date.now(), status: "code" };
  }

  if (data?.status === "passkey") {
    return data;
  }

  return { status: data?.status === "tooMany" ? "tooMany" : "failed" };
}

function Problem({ of }: { of: CodeProblem }) {
  return (
    <p className="text-destructive-text text-sm" role="status">
      {useCodeProblems()[of]}
    </p>
  );
}

function CodeStep({ onAsk, onPassed }: { onAsk: () => Promise<void>; onPassed: () => void }) {
  const t = useExtracted();
  const [problem, setProblem] = useState<CodeProblem | null>(null);
  const [isChecking, startCheck] = useTransition();
  const [isSending, startSend] = useTransition();

  function check(code: string) {
    startCheck(async () => {
      const { data } = await safeAsync(() => passSecondStepAction({ code }));

      if (data?.status === "passed") {
        onPassed();
      } else {
        setProblem(!data || data.status === "signedOut" ? "failed" : data.status);
      }
    });
  }

  return (
    <DrawerContent className="flex flex-col items-start gap-2 pt-6">
      <CodeBoxes busy={isChecking} onTyped={check} problem={problem} />
      <Button
        busy={isSending}
        edge="start"
        onClick={() => startSend(onAsk)}
        type="button"
        variant="ghost"
      >
        {t("Send a new code")}
      </Button>
    </DrawerContent>
  );
}

function PasskeyStep({
  onAsk,
  onPassed,
  options,
}: {
  onAsk: (byEmail: boolean) => Promise<void>;
  onPassed: () => void;
  options: PasskeyApprovalOptions;
}) {
  const t = useExtracted();
  const [hasFailed, setHasFailed] = useState(false);
  const [isSigning, startSigning] = useTransition();
  const [isSending, startSend] = useTransition();

  function sign() {
    startSigning(async () => {
      const { data } = await safeAsync(async () => {
        const { signWithPasskey } = await import("@zoonk/auth/passkeys/passkey-browser");
        const approval = await signWithPasskey(options);
        return approval ? passSecondStepAction({ approval }) : null;
      });

      if (data?.status === "passed") {
        onPassed();
        return;
      }

      // A challenge is spent on its first use, so the next press needs another.
      setHasFailed(true);
      await safeAsync(() => onAsk(false));
    });
  }

  return (
    <>
      {hasFailed && (
        <DrawerContent>
          <Problem of="failed" />
        </DrawerContent>
      )}
      <DrawerFooter>
        <Button
          busy={isSending}
          onClick={() => startSend(() => onAsk(true))}
          size="lg"
          type="button"
          variant="ghost"
        >
          {t("Email me a code")}
        </Button>
        <EnterButton autoFocus busy={isSigning} onClick={sign} size="lg" type="button">
          {t("Use your passkey")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

function AskedStep({
  asked,
  onAsk,
  onPassed,
}: {
  asked: Asked;
  onAsk: (byEmail: boolean) => Promise<void>;
  onPassed: () => void;
}) {
  const t = useExtracted();

  if (asked.status === "code") {
    return <CodeStep key={asked.round} onAsk={() => onAsk(true)} onPassed={onPassed} />;
  }

  if (asked.status === "passkey") {
    return <PasskeyStep onAsk={onAsk} onPassed={onPassed} options={asked.options} />;
  }

  if (asked.status === "tooMany") {
    return (
      <DrawerContent className="pt-2">
        <Problem of="tooMany" />
      </DrawerContent>
    );
  }

  return asked.status === "failed" ? (
    <DrawerFooter>
      <Button onClick={() => void onAsk(false)} size="lg" type="button">
        {t("Try again")}
      </Button>
    </DrawerFooter>
  ) : (
    // As tall as what comes, so nothing jumps under a hand already typing.
    <DrawerContent className="pt-6 pb-24">
      <Skeleton className="h-14 w-full rounded-lg" />
    </DrawerContent>
  );
}

/** One question over the screen: the person's passkey, or six digits we emailed. */
export function SecondStepSheet({
  onClose,
  onPassed,
}: {
  onClose: () => void;
  onPassed: () => void;
}) {
  const t = useExtracted();
  const [asked, setAsked] = useState<Asked>({ status: "loading" });

  const onAsk = async (byEmail: boolean) => {
    setAsked(await ask(byEmail));
  };

  useEffect(() => {
    const closed = new AbortController();

    void ask(false).then((first) => {
      if (!closed.signal.aborted) {
        setAsked(first);
      }
    });

    return () => closed.abort();
  }, []);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Confirm it’s you")}</DrawerTitle>
          {asked.status === "loading" && <Skeleton className="h-5 w-2/3 rounded-md" />}
          {asked.status === "code" && (
            <DrawerDescription className="wrap-anywhere">
              {t("Type the code we sent to {email}.", { email: asked.email })}
            </DrawerDescription>
          )}
        </SheetHeader>
        <AskedStep asked={asked} onAsk={onAsk} onPassed={onPassed} />
      </DrawerPopup>
    </Drawer>
  );
}
