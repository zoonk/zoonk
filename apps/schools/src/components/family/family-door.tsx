"use client";

import { sendFamilyCode } from "@/lib/enter/enter-requests";
import { askCodeByAddressAction } from "@/lib/family-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { StepBack } from "../setup/step-back";
import { StepPage } from "../setup/step-page";
import { TextStep } from "../setup/text-step";
import { AccountHere } from "./account-here";
import { CodeBoxes, useCodeProblems } from "./family-code";
import { useFamilySignIn } from "./use-family-sign-in";

type Asked = { address: string; attemptId: string };
type AskedStatus = Awaited<ReturnType<typeof askCodeByAddressAction>>["status"];

const ASKED_KEY = "zoonk-family-asked";

/**
 * Kept for this tab: an old phone drops the page while its owner reads the code in their mail app, and the code
 * only opens what asked for it.
 */
function keepAsked(asked: Asked | null): void {
  try {
    if (asked) {
      sessionStorage.setItem(ASKED_KEY, JSON.stringify(asked));
    } else {
      sessionStorage.removeItem(ASKED_KEY);
    }
  } catch {
    // A browser that blocks storage asks again.
  }
}

function readAsked(): string | null {
  try {
    return sessionStorage.getItem(ASKED_KEY);
  } catch {
    return null;
  }
}

/** The code, for the address they typed. It never says whether a school has it. */
function TypedCode({
  asked: { address, attemptId },
  ask,
  isAsking,
  onBack,
}: {
  ask: (address: string) => Promise<AskedStatus | null>;
  asked: Asked;
  isAsking: boolean;
  onBack: () => void;
}) {
  const t = useExtracted();
  const words = useCodeProblems();

  const { check, here, isChecking, problem, setProblem } = useFamilySignIn({
    next: "/today",
    send: async (typed) => {
      const answer = await sendFamilyCode({ ...typed, address, attemptId });

      if (answer?.status === "ready" || answer?.status === "joined") {
        keepAsked(null);
      }

      return answer;
    },
  });

  const askAgain = async () => {
    const status = await ask(address);
    const failed = status === "tooMany" ? status : "failed";
    setProblem(status === "sent" ? null : failed);
  };

  if (here) {
    return <AccountHere {...here} busy={isChecking} />;
  }

  const isOver = problem === "gone" || problem === "tooMany";

  return (
    <StepPage
      bar={
        problem === "gone" ? (
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={isAsking} onClick={() => void askAgain()}>
                {t("Send me a code")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        ) : undefined
      }
      start={<StepBack onBack={onBack} />}
      title={t("Type your code")}
    >
      {isOver ? (
        <p className="text-destructive-text text-base" role="status">
          {words[problem]}
        </p>
      ) : (
        <>
          <p className="text-lg wrap-anywhere">
            {t("If your school has {address}, a code is on its way there.", { address })}
          </p>
          <CodeBoxes busy={isChecking} onTyped={check} problem={problem} />
          <Button
            busy={isAsking}
            className="self-start"
            edge="start"
            onClick={() => void askAgain()}
            variant="ghost"
          >
            {t("Send a new code")}
          </Button>
        </>
      )}
    </StepPage>
  );
}

function Door({ kept, takesPhones }: { kept: Asked | null; takesPhones: boolean }) {
  const t = useExtracted();
  const [asked, setAsked] = useState(kept);
  const [isTyping, setIsTyping] = useState(kept === null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isAsking, startAsking] = useTransition();

  /** The same address keeps its try, so an earlier code still on its way opens it too. */
  const ask = (address: string) => {
    const next =
      asked?.address === address ? asked : { address, attemptId: globalThis.crypto.randomUUID() };

    const { promise, resolve } = Promise.withResolvers<AskedStatus | null>();

    startAsking(async () => {
      const { data } = await safeAsync(() => askCodeByAddressAction(next));

      if (data?.status === "sent") {
        keepAsked(next);
        setAsked(next);
        setIsTyping(false);
      }

      resolve(data?.status ?? null);
    });

    return promise;
  };

  if (asked && !isTyping) {
    return (
      <TypedCode
        ask={ask}
        asked={asked}
        isAsking={isAsking}
        key={asked.attemptId}
        onBack={() => {
          setProblem(null);
          setIsTyping(true);
        }}
      />
    );
  }

  const words: Partial<Record<AskedStatus, string>> = {
    cantReach: t("We can’t send a code to that phone. Type your email."),
    tooMany: t("Too many tries today. Try again tomorrow."),
    unreadable: takesPhones
      ? t("Write an email address, or a phone with its area code.")
      : t("Write an email address."),
  };

  const start = async (address: string) => {
    const status = await ask(address);

    if (status !== "sent") {
      setProblem((status && words[status]) ?? t("That didn’t work. Try again."));
    }
  };

  return (
    <TextStep
      action={t("Send me a code")}
      autoComplete="email"
      busy={isAsking}
      inputMode={takesPhones ? undefined : "email"}
      onNext={(address) => void start(address)}
      problem={problem}
      start={asked?.address}
      title={
        takesPhones
          ? t("Which email or phone does the school have for you?")
          : t("Which email does the school have for you?")
      }
    />
  );
}

/** A family's way in with no message at hand: the address their school has, and the code sent there. */
export function FamilyDoor({ takesPhones }: { takesPhones: boolean }) {
  const kept = useBrowserValue(readAsked, () => null);

  return (
    <Door
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepAsked` writes it.
      kept={kept ? (JSON.parse(kept) as Asked) : null}
      key={kept ? "kept" : "new"}
      takesPhones={takesPhones}
    />
  );
}
