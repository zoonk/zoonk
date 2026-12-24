"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { makeSituationAction } from "./own-actions";
import { usePracticeAction } from "./use-practice-action";
import { useStopText } from "./use-stop-text";

const MAX_CHARACTERS = 1000;

/** One sentence makes a conversation the whole team can practice, once it passes its own test. */
export function MakeScreen({ company }: { company: string }) {
  const t = useExtracted();
  const make = usePracticeAction();
  const describeStop = useStopText();
  const fieldId = useId();
  const [description, setDescription] = useState("");
  const [stop, setStop] = useState<string | null>(null);

  function send() {
    setStop(null);

    make.run(async () => {
      const answer = await makeSituationAction({
        company,
        description,
        requestId: crypto.randomUUID(),
      });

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
        <TaskMainButton busy={make.isBusy} disabled={description.trim() === ""} onClick={send}>
          {t({
            description:
              "A button. Has a conversation to practice written from what somebody typed.",
            message: "Make it",
          })}
        </TaskMainButton>
      }
      headerTitle={t({
        description: "[noun] The page of calls and chats somebody practices before the real ones.",
        message: "Practice",
      })}
    >
      <section className="flex flex-col gap-3">
        <h1 className="text-title text-balance">
          <label htmlFor={fieldId}>
            {t({
              description: "Over a field: the difficult conversation a team should practice.",
              message: "What should your team be ready for?",
            })}
          </label>
        </h1>
        <Textarea
          autoFocus
          className="min-h-32"
          id={fieldId}
          maxLength={MAX_CHARACTERS}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t("A customer who wants a refund after 45 days")}
          value={description}
        />
        {stop && (
          <p className="text-sm font-medium" role="alert">
            {describeStop(stop)}
          </p>
        )}
      </section>
    </TaskFrame>
  );
}
