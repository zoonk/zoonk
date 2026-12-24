"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";
import { useStopText } from "./use-stop-text";

const MAX_CHARACTERS = 1000;

/** A conversation to practice, in somebody's own words. What stops one from being made is said under them. */
export function DescribeScreen({
  action,
  children,
  company,
  onSend,
  placeholder,
  title,
}: {
  /** What the button says. */
  action: string;
  children?: React.ReactNode;
  company: string;
  onSend: (description: string) => Promise<NonNullable<PracticeAnswer> & { stop: string | null }>;
  placeholder: string;
  title: string;
}) {
  const t = useExtracted();
  const { isBusy, run } = usePracticeAction();
  const describeStop = useStopText();
  const id = useId();
  const [description, setDescription] = useState("");
  const [stop, setStop] = useState<string | null>(null);

  function send() {
    setStop(null);

    run(async () => {
      const answer = await onSend(description);

      if (answer.stop) {
        setStop(answer.stop);
        return null;
      }

      return answer;
    });
  }

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <TaskMainButton busy={isBusy} disabled={description.trim() === ""} onClick={send}>
          {action}
        </TaskMainButton>
      }
      headerTitle={t({
        description: "[noun] The page of calls and chats somebody practices before the real ones.",
        message: "Practice",
      })}
    >
      <h1 className="text-title text-balance">
        <label htmlFor={id}>{title}</label>
      </h1>
      <div className="flex flex-col gap-3">
        <Textarea
          autoFocus
          className="min-h-36"
          id={id}
          maxLength={MAX_CHARACTERS}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={placeholder}
          value={description}
        />
        {stop && (
          <p className="text-sm font-medium" role="alert">
            {describeStop(stop)}
          </p>
        )}
        {children}
      </div>
    </TaskFrame>
  );
}
