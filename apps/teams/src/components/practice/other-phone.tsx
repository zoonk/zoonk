"use client";

import { useShare } from "@/components/people/use-share";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { PracticeButtons } from "./practice-buttons";

const HALF = 3;

/** What the other phone scans, types or gets as a message, before whoever started sees their own side. */
export function OtherPhone({
  code,
  exitHref,
  qr,
  startHref,
  title,
  url,
}: {
  /** To type, where there's an account to type it in. */
  code?: string;
  exitHref: string;
  /** The same address, drawn on the server. */
  qr: React.ReactNode;
  startHref: string;
  /** The conversation. */
  title: string;
  url: string;
}) {
  const t = useExtracted();
  const { send } = useShare(t("Practice with me: {url}", { url }));

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <PracticeButtons>
          <LearnLink
            className={buttonVariants({
              className: "max-lg:flex-1",
              size: "xl",
              variant: "outline",
            })}
            href={startHref}
          >
            {t("Start")}
          </LearnLink>
          <TaskMainButton onClick={send}>{t("Send the link")}</TaskMainButton>
        </PracticeButtons>
      }
      headerTitle={title}
    >
      <div className="flex flex-col items-center gap-6 pt-4 text-center">
        <h1 className="text-title text-balance">{t("Your colleague scans this")}</h1>
        {qr}
        {code && (
          <p className="font-mono text-3xl tracking-widest tabular-nums select-all">
            {code.slice(0, HALF)} {code.slice(HALF)}
          </p>
        )}
      </div>
    </TaskFrame>
  );
}
