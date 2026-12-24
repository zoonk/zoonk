"use client";

import { sendFamilyCode } from "@/lib/enter/enter-requests";
import { askFamilyCodeAction } from "@/lib/family-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CODE_LENGTH, CodeInput } from "@zoonk/ui/components/code-input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useEndSession } from "../enter/adult-here";
import { StepPage, type StepSchool } from "../setup/step-page";

type Problem = "failed" | "gone" | "notFound" | "tooMany" | "wrong";

function useCodeProblems(): Record<Problem, string> {
  const t = useExtracted();

  return {
    failed: t("That didn’t work. Try again."),
    gone: t("That code no longer works."),
    notFound: t("This link doesn’t open anything anymore. Ask the school."),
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
  problem: Problem | null;
}) {
  const t = useExtracted();
  const problemId = useId();
  const words = useCodeProblems();
  const [code, setCode] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const shown = isTyping ? null : problem;

  return (
    <div className="flex flex-col gap-3">
      <CodeInput
        aria-describedby={problemId}
        aria-label={t("Your code")}
        autoFocus
        disabled={busy}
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
        value={code.slice(0, CODE_LENGTH)}
      />
      <p className="text-destructive-text min-h-5 text-sm" id={problemId} role="status">
        {shown && words[shown]}
      </p>
    </div>
  );
}

/** Whose account gets the children, when somebody is signed in here already. */
function AccountHere({
  busy,
  name,
  onEnded,
  onJoin,
  school,
}: {
  busy: boolean;
  name: string;
  onEnded: () => void;
  onJoin: () => void;
  school?: StepSchool;
}) {
  const t = useExtracted();
  const { end, isEnding } = useEndSession({ name, onEnded });

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button busy={isEnding} disabled={busy} onClick={end} size="xl" variant="outline">
                {t("That’s not me")}
              </Button>
            }
          >
            <EnterButton busy={busy} disabled={isEnding} onClick={onJoin}>
              {t({
                description: "[pass-option] An answer to a question on the screen.",
                message: "Yes",
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      school={school}
      title={t("Are you {name}?", { name })}
    />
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
  const locale = useAppLocale();
  const words = useCodeProblems();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Who is signed in here, and the code they typed. */
  const [here, setHere] = useState<{ code: string; name: string } | null>(null);
  const [isAsking, startAsking] = useTransition();
  const [isChecking, startChecking] = useTransition();

  const ask = () =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askFamilyCodeAction(link));
      setProblem(data?.status === "sent" ? null : (data?.status ?? "failed"));
      setSentTo(data?.status === "sent" ? data.sentTo : null);
    });

  const check = (code: string, joinsAccount = false) =>
    startChecking(async () => {
      const { data: answer } = await safeAsync(() => sendFamilyCode({ code, joinsAccount, link }));

      if (answer?.status === "ready" || answer?.status === "joined") {
        announceAuthChange();
        location.replace(getPathname({ href: next, locale }));
      } else if (answer?.status === "adultSignedIn") {
        setHere({ code, name: answer.name });
      } else {
        setHere(null);
        setProblem(answer?.status ?? "failed");
      }
    });

  if (here) {
    return (
      <AccountHere
        busy={isChecking}
        name={here.name}
        onEnded={() => check(here.code)}
        onJoin={() => check(here.code, true)}
        school={school}
      />
    );
  }

  const isOver = problem === "gone" || problem === "tooMany" || problem === "notFound";

  return (
    <StepPage
      bar={
        (!sentTo || problem === "gone") && problem !== "notFound" ? (
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={isAsking} disabled={problem === "tooMany"} onClick={ask}>
                {t("Send me a code")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        ) : undefined
      }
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
