"use client";

import { askSecondStepAction, passSecondStepAction } from "@/lib/second-step-actions";
import { type PasskeyApprovalOptions } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { CODE_LENGTH, CodeInput } from "@zoonk/ui/components/code-input";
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
import { useEffect, useId, useRef, useState, useTransition } from "react";

/** What we're asking for. `failed`: the question itself didn't come. */
type Asked =
  | { email: string; round: number; status: "code" }
  | { options: PasskeyApprovalOptions; status: "passkey" }
  | { status: "failed" | "loading" | "tooMany" };

type Problem = "failed" | "gone" | "tooMany" | "wrong" | null;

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

function ProblemLine({ id, problem }: { id?: string; problem: Problem }) {
  const t = useExtracted();

  const words = {
    failed: t("That didn’t work. Try again."),
    gone: t("That code no longer works."),
    tooMany: t("Too many tries today. Try again tomorrow."),
    wrong: t("That code isn’t right. Try again."),
  };

  return (
    <p className="text-destructive-text text-sm empty:hidden" id={id} role="status">
      {problem && words[problem]}
    </p>
  );
}

function CodeStep({ onAsk, onPassed }: { onAsk: () => Promise<void>; onPassed: () => void }) {
  const t = useExtracted();
  const problemId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<Problem>(null);
  const [isChecking, startCheck] = useTransition();
  const [isSending, startSend] = useTransition();
  /** This code opens nothing anymore. */
  const isOver = problem === "gone" || problem === "tooMany";

  function check() {
    startCheck(async () => {
      const { data } = await safeAsync(() => passSecondStepAction({ code }));

      if (data?.status === "passed") {
        onPassed();
      } else {
        setProblem(!data || data.status === "signedOut" ? "failed" : data.status);
        // Empty boxes, so the next try starts by typing.
        setCode("");
      }
    });
  }

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        check();
      }}
      ref={formRef}
    >
      <DrawerContent className="flex flex-col gap-3 pt-2">
        <CodeInput
          aria-describedby={problemId}
          aria-label={t("Code from the email")}
          autoFocus
          disabled={isOver}
          invalid={problem === "wrong"}
          onChange={(next) => {
            setCode(next);
            setProblem(null);
          }}
          onComplete={() => formRef.current?.requestSubmit()}
          value={code}
        />
        <ProblemLine id={problemId} problem={problem} />
      </DrawerContent>
      <DrawerFooter>
        <Button
          busy={isSending}
          onClick={() => startSend(onAsk)}
          size="lg"
          type="button"
          variant={isOver ? "default" : "ghost"}
        >
          {t("Send a new code")}
        </Button>
        {!isOver && (
          <EnterButton
            busy={isChecking}
            disabled={code.length < CODE_LENGTH}
            size="lg"
            type="submit"
          >
            {t("Continue")}
          </EnterButton>
        )}
      </DrawerFooter>
    </form>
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
      <DrawerContent className="empty:hidden">
        <ProblemLine problem={hasFailed ? "failed" : null} />
      </DrawerContent>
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
        <ProblemLine problem="tooMany" />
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
    <DrawerContent className="pt-2">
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
          {asked.status === "code" && (
            <DrawerDescription className="wrap-anywhere">
              {t("Enter the code we sent to {email}.", { email: asked.email })}
            </DrawerDescription>
          )}
        </SheetHeader>
        <AskedStep asked={asked} onAsk={onAsk} onPassed={onPassed} />
      </DrawerPopup>
    </Drawer>
  );
}
