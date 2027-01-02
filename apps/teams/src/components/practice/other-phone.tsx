"use client";

import { useShare } from "@/components/people/use-share";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

const HALF = 3;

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
  qr: React.ReactNode;
  startHref: string;
  title: string;
  url: string;
}) {
  const t = useExtracted();
  const { send } = useShare(t("Practice with me: {url}", { url }));

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions>
          <LearnLink className={buttonVariants({ variant: "outline" })} href={startHref}>
            {t({
              description:
                "[start-button] Begins an activity, lesson, goal, or other learning flow.",
              message: "Start",
            })}
          </LearnLink>
          <TaskMainButton onClick={send}>{t("Send the link")}</TaskMainButton>
        </TaskActions>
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
