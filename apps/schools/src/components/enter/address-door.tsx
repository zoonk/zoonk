"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { CodeBoxes, type CodeProblem, useCodeProblems } from "../family/family-code";
import { type PictureKind } from "../look/kind-stickers";
import { StepBack } from "../setup/step-back";
import { StepPage } from "../setup/step-page";
import { TextStep } from "../setup/text-step";

type AskedAddress = { address: string; attemptId: string };
type AskedStatus = "cantReach" | "sent" | "tooMany" | "unreadable";

/**
 * Kept for this tab: an old phone drops the page while its owner reads the code in their mail app, and the code
 * only opens what asked for it.
 */
function keepAsked(key: string, asked: AskedAddress | null): void {
  try {
    if (asked) {
      sessionStorage.setItem(key, JSON.stringify(asked));
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // A browser that blocks storage asks again.
  }
}

function readAsked(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** What the code's screen gets, whoever it's for. */
export type AskedCode = {
  /** Sends another to the same address. */
  askAgain: () => Promise<AskedStatus | null>;
  asked: AskedAddress;
  isAsking: boolean;
  onBack: () => void;
  /** The code opened what it's for, so this tab forgets it. */
  onIn: () => void;
};

/** The code, for the address they typed. It never says whether a school has it. */
export function TypedCodeStep({
  askAgain,
  asked: { address },
  isAsking,
  isChecking,
  onBack,
  onTyped,
  problem,
  setProblem,
}: Omit<AskedCode, "onIn"> & {
  isChecking: boolean;
  onTyped: (code: string) => void;
  problem: CodeProblem | null;
  setProblem: (problem: CodeProblem | null) => void;
}) {
  const t = useExtracted();
  const words = useCodeProblems();

  const again = async () => {
    const status = await askAgain();
    const failed = status === "tooMany" ? status : "failed";
    setProblem(status === "sent" ? null : failed);
  };

  const isOver = problem === "gone" || problem === "tooMany";

  return (
    <StepPage
      bar={
        problem === "gone" ? (
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={isAsking} onClick={() => void again()}>
                {t("Send me a code")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        ) : undefined
      }
      picture="message"
      start={<StepBack onBack={onBack} />}
      title={t("Type your code")}
    >
      {isOver ? (
        <p className="text-destructive-text text-base" role="status">
          {words[problem]}
        </p>
      ) : (
        <>
          <p className="text-center text-base text-pretty wrap-anywhere">
            {t("If your school has {address}, a code is on its way there.", { address })}
          </p>
          <CodeBoxes busy={isChecking} onTyped={onTyped} problem={problem} />
          <Button
            busy={isAsking}
            className="self-start"
            edge="start"
            onClick={() => void again()}
            variant="ghost"
          >
            {t("Send a new code")}
          </Button>
        </>
      )}
    </StepPage>
  );
}

type DoorProps = {
  ask: (typed: AskedAddress) => Promise<{ status: AskedStatus }>;
  /** The screen the code is typed on. */
  code: React.ComponentType<AskedCode>;
  /** Where this tab keeps what was asked for. */
  keptAs: string;
  onBack?: () => void;
  /** Over the question. */
  picture: PictureKind;
  takesPhones?: boolean;
  title: string;
};

function Door({
  ask: send,
  code: Code,
  kept,
  keptAs,
  onBack,
  picture,
  takesPhones = false,
  title,
}: DoorProps & { kept: AskedAddress | null }) {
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
      const { data } = await safeAsync(() => send(next));

      if (data?.status === "sent") {
        keepAsked(keptAs, next);
        setAsked(next);
        setIsTyping(false);
      }

      resolve(data?.status ?? null);
    });

    return promise;
  };

  if (asked && !isTyping) {
    return (
      <Code
        askAgain={() => ask(asked.address)}
        asked={asked}
        isAsking={isAsking}
        key={asked.attemptId}
        onBack={() => {
          setProblem(null);
          setIsTyping(true);
        }}
        onIn={() => keepAsked(keptAs, null)}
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
      onBack={onBack}
      onNext={(address) => void start(address)}
      picture={picture}
      problem={problem}
      start={asked?.address}
      title={title}
    />
  );
}

/** A way in with nothing at hand: the address their school has, and the code sent there. */
export function AddressDoor(props: DoorProps) {
  const kept = useBrowserValue(
    () => readAsked(props.keptAs),
    () => null,
  );

  return (
    <Door
      {...props}
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepAsked` writes it.
      kept={kept ? (JSON.parse(kept) as AskedAddress) : null}
      key={kept ? "kept" : "new"}
    />
  );
}
