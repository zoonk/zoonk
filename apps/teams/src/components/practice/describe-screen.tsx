"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { PracticeStage, StageMiddle } from "./practice-stage";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";
import { useStopText } from "./use-stop-text";

const MAX_CHARACTERS = 1000;
const FACE = 168;

/** While somebody is thought up: the place their face takes. */
function ThinkingUp({ exitHref }: { exitHref: string }) {
  const t = useExtracted();

  return (
    <PracticeStage>
      <TaskFrame exitHref={exitHref}>
        <StageMiddle className="gap-6">
          <span className="motion-safe:animate-pulse">
            <PersonFace isNamed person={{ id: "", name: "" }} size={FACE}>
              <span className="bg-surface-3 size-full" />
            </PersonFace>
          </span>
          <h1 className="text-lg font-medium text-balance" role="status">
            {t({
              description:
                "While an AI writes who somebody will practice a hard conversation with, for about 15 seconds.",
              message: "Working out who you’ll talk to…",
            })}
          </h1>
        </StageMiddle>
      </TaskFrame>
    </PracticeStage>
  );
}

/** One field about a hard conversation, and somebody to have it with comes back. */
export function DescribeScreen({
  action,
  children,
  company,
  cost,
  defaultValue = "",
  onSend,
  placeholder,
  title,
}: {
  action: string;
  /** One quiet line under the field. */
  children?: React.ReactNode;
  company: string;
  /** Beside the press that spends it. */
  cost?: string;
  defaultValue?: string;
  onSend: (description: string) => Promise<NonNullable<PracticeAnswer> & { stop: string | null }>;
  placeholder: string;
  title: string;
}) {
  const { isBusy, run } = usePracticeAction();
  const exitHref = getCompanyPath(company, "/practice");
  const describeStop = useStopText();
  const id = useId();
  const [description, setDescription] = useState(defaultValue);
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

  if (isBusy) {
    return <ThinkingUp exitHref={exitHref} />;
  }

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <div className="flex w-full items-center justify-end gap-3">
          {cost && <span className="text-muted-foreground shrink-0 text-sm">{cost}</span>}
          <TaskMainButton disabled={description.trim() === ""} onClick={send}>
            {action}
          </TaskMainButton>
        </div>
      }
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
