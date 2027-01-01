"use client";

import { sendFamilyCode } from "@/lib/enter/enter-requests";
import { askFamilyCodeAction } from "@/lib/family-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { type getPathname } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CODE_LENGTH, CodeInput } from "@zoonk/ui/components/code-input";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { StepPage, type StepSchool } from "../setup/step-page";
import { AccountHere } from "./account-here";
import { ToFamilyDoor } from "./to-family-door";
import { useFamilySignIn } from "./use-family-sign-in";

export type CodeProblem = "failed" | "gone" | "notFound" | "tooMany" | "wrong";

export function useCodeProblems(): Record<CodeProblem, string> {
  const t = useExtracted();

  return {
    failed: t("That didn’t work. Try again."),
    gone: t("That code no longer works."),
    notFound: t("This link doesn’t open anything anymore."),
    tooMany: t("Too many tries today. Try again tomorrow."),
    wrong: t("That code isn’t right. Try again."),
  };
}

/** The six digits, checked as the last one is typed. */
export function CodeBoxes({
  busy,
  onTyped,
  problem,
}: {
  busy: boolean;
  onTyped: (code: string) => void;
  problem: CodeProblem | null;
}) {
  const t = useExtracted();
  const problemId = useId();
  const words = useCodeProblems();
  const [code, setCode] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const shown = isTyping ? null : problem;
  const problemWords = shown && words[shown];

  return (
    <div className="flex w-full flex-col gap-3">
      <CodeInput
        aria-describedby={problemId}
        aria-label={t("Your code")}
        autoFocus
        containerClassName={busy ? "opacity-50" : undefined}
        invalid={shown === "wrong"}
        onChange={(next) => {
          setCode(next);
          setIsTyping(true);
        }}
        onComplete={(typed: string) => {
          setCode("");
          setIsTyping(false);
          onTyped(typed);
        }}
        // Never disabled: that takes the cursor away, and a wrong code is typed again at once.
        readOnly={busy}
        value={code.slice(0, CODE_LENGTH)}
      />
      <p className="text-destructive-text min-h-5 text-sm" id={problemId} role="status">
        {busy ? <Spinner aria-label={t("Checking")} className="text-foreground" /> : problemWords}
      </p>
    </div>
  );
}

/**
 * Everything beyond the one message asks for a code sent to the phone or address it went to, so whoever it was
 * forwarded to stays at that message.
 */
export function FamilyCode({
  link,
  next,
  onBack,
  school,
  title,
}: {
  link: string;
  /** The page the code opens. */
  next: Parameters<typeof getPathname>[0]["href"];
  onBack: React.ReactNode;
  school?: StepSchool;
  /** What they asked to see, when it's one thing. */
  title?: string;
}) {
  const t = useExtracted();
  const words = useCodeProblems();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isAsking, startAsking] = useTransition();

  const { check, here, isChecking, problem, setProblem } = useFamilySignIn({
    next,
    send: (typed) => sendFamilyCode({ ...typed, link }),
  });

  const ask = () =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askFamilyCodeAction(link));
      setProblem(data?.status === "sent" ? null : (data?.status ?? "failed"));
      setSentTo(data?.status === "sent" ? data.sentTo : null);
    });

  if (here) {
    return <AccountHere {...here} busy={isChecking} school={school} />;
  }

  const isOver = problem === "gone" || problem === "tooMany" || problem === "notFound";
  const canAsk = !sentTo || problem === "gone";

  const bar =
    problem === "notFound" ? (
      <ToFamilyDoor />
    ) : (
      canAsk && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={isAsking} disabled={problem === "tooMany"} onClick={ask}>
              {t("Send me a code")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )
    );

  return (
    <StepPage
      bar={bar}
      picture={sentTo ? "message" : "home"}
      school={school}
      start={onBack}
      title={
        sentTo
          ? t("Type the code we sent to {address}", { address: sentTo })
          : (title ?? t("See all your children in one place"))
      }
    >
      {sentTo && !isOver ? (
        <>
          <CodeBoxes busy={isChecking} onTyped={check} problem={problem} />
          <Button busy={isAsking} className="self-start" edge="start" onClick={ask} variant="ghost">
            {t("Send a new code")}
          </Button>
        </>
      ) : (
        problem && (
          <p className="text-destructive-text text-base" role="status">
            {words[problem]}
          </p>
        )
      )}
    </StepPage>
  );
}
