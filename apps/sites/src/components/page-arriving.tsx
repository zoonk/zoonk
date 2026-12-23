"use client";

import { resumePageAction } from "@/lib/page-actions";
import { usePageProgress } from "@/lib/use-page-progress";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-wait";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

const CHECK_MS = 1500;
/** Longer than a page usually takes to start, so asking again finds only a start that was lost. */
const RESUME_MS = 20_000;

/** Far longer than any page takes to make. */
const GIVE_UP_MINUTES = 5;

type StepState = "done" | "now" | "todo";

function StepMark({ state }: { state: StepState }) {
  if (state === "now") {
    return <Spinner aria-hidden="true" className="size-5" />;
  }

  return state === "done" ? <DoneMark className="size-5" /> : <StatusMark status="todo" />;
}

/** The wait shows the page's own parts arriving, then gives way to the page as soon as it can be read. */
export function PageArriving({
  mark,
  progress,
  siteRead,
  website,
}: {
  mark: React.ReactNode;
  progress: string;
  siteRead: boolean;
  website: string;
}) {
  const t = useExtracted();

  const wait = usePageProgress({
    active: true,
    intervalMs: CHECK_MS,
    progress,
    timeoutMs: GIVE_UP_MINUTES * MS_PER_MINUTE,
  });

  const isWaiting = wait.status === "polling";

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = setInterval(() => void safeAsync(resumePageAction), RESUME_MS);
    return () => clearInterval(timer);
  }, [isWaiting]);

  const tryAgain = () => {
    void safeAsync(resumePageAction);
    wait.restart();
  };

  const steps: { label: string; state: StepState }[] = [
    { label: website, state: siteRead ? "done" : "now" },
    {
      label: t({
        description:
          "The question a company's page asks its visitors, such as “What do you want to do with Marlowick?”.",
        message: "Your page’s question",
      }),
      state: siteRead ? "now" : "todo",
    },
    { label: t("Your first course"), state: "todo" },
  ];

  return (
    <main className="bg-background flex min-h-dvh flex-col items-center justify-center gap-10 px-4">
      {mark}
      <h1 className="text-headline text-center text-balance">{t("Making your page")}</h1>
      <ol aria-live="polite" className="flex w-64 max-w-full flex-col gap-4 text-base">
        {steps.map(({ label, state }) => (
          <li
            aria-current={state === "now" ? "step" : undefined}
            className="flex min-w-0 items-center gap-3"
            key={label}
          >
            <span className="flex size-5 shrink-0 items-center justify-center">
              <StepMark state={state} />
            </span>
            <span className={cn("truncate", state !== "now" && "text-muted-foreground")}>
              {label}
            </span>
          </li>
        ))}
      </ol>
      {!isWaiting && (
        <GenerationFailureNotice
          failure={wait.status === "failed" ? "connection" : "generation"}
          retry={tryAgain}
        />
      )}
    </main>
  );
}
