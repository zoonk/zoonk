"use client";

import { resumePageAction } from "@/lib/page-actions";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_MS = 1500;
/** Longer than a page usually takes to start, so asking again finds only a start that was lost. */
const RESUME_MS = 20_000;

type Progress = "done" | "now" | "todo";

function StepMark({ progress }: { progress: Progress }) {
  if (progress === "now") {
    return <Spinner aria-hidden="true" className="size-5" />;
  }

  return progress === "done" ? <DoneMark className="size-5" /> : <StatusMark status="todo" />;
}

/** The wait shows the page's own parts arriving, then gives way to the page as soon as it can be read. */
export function PageArriving({
  mark,
  siteRead,
  website,
}: {
  mark: React.ReactNode;
  siteRead: boolean;
  website: string;
}) {
  const t = useExtracted();
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), CHECK_MS);
    return () => clearInterval(timer);
  }, [router]);

  useEffect(() => {
    const timer = setInterval(() => void safeAsync(resumePageAction), RESUME_MS);
    return () => clearInterval(timer);
  }, []);

  const steps: { label: string; progress: Progress }[] = [
    { label: website, progress: siteRead ? "done" : "now" },
    { label: t("Your question"), progress: siteRead ? "now" : "todo" },
    { label: t("Your first course"), progress: "todo" },
  ];

  return (
    <main className="bg-background flex min-h-dvh flex-col items-center justify-center gap-10 px-4">
      {mark}
      <h1 className="text-headline text-center text-balance">{t("Making your page")}</h1>
      <ol aria-live="polite" className="flex w-64 max-w-full flex-col gap-4 text-base">
        {steps.map(({ label, progress }) => (
          <li
            aria-current={progress === "now" ? "step" : undefined}
            className="flex min-w-0 items-center gap-3"
            key={label}
          >
            <span className="flex size-5 shrink-0 items-center justify-center">
              <StepMark progress={progress} />
            </span>
            <span className={cn("truncate", progress !== "now" && "text-muted-foreground")}>
              {label}
            </span>
          </li>
        ))}
      </ol>
    </main>
  );
}
