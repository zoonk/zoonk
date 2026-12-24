"use client";

import { useCompany } from "@/components/app/company-context";
import { getCompanyPath } from "@/lib/company-paths";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Textarea } from "@zoonk/ui/components/textarea";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { startOwnAction } from "./own-actions";
import { QuietLine } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";
import { useStopText } from "./use-stop-text";

const MAX_CHARACTERS = 1000;

/** Something real, coming up, in their own words. It's theirs alone. */
export function OwnScreen({ company }: { company: string }) {
  const t = useExtracted();
  const leads = useCompany()?.current.leads ?? false;
  const start = usePracticeAction();
  const describeStop = useStopText();
  const id = useId();
  const [description, setDescription] = useState("");
  const [stop, setStop] = useState<string | null>(null);

  function send() {
    setStop(null);

    start.run(async () => {
      const answer = await startOwnAction({ company, description, runId: crypto.randomUUID() });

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
        <TaskMainButton busy={start.isBusy} disabled={description.trim() === ""} onClick={send}>
          {t({
            description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
            message: "Start",
          })}
        </TaskMainButton>
      }
      headerTitle={t({
        description: "[noun] The page of calls and chats somebody practices before the real ones.",
        message: "Practice",
      })}
    >
      <h1 className="text-title text-balance">
        <label htmlFor={id}>
          {t({
            description:
              "Asks somebody at work which difficult conversation they have to have soon.",
            message: "What do you have coming up?",
          })}
        </label>
      </h1>
      <div className="flex flex-col gap-3">
        <Textarea
          autoFocus
          className="min-h-36"
          id={id}
          maxLength={MAX_CHARACTERS}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={
            leads
              ? t({
                  description:
                    "An example in a field, for whoever leads a team: a conversation they have to have and what they can offer. Use a name common where the language is spoken. “Lead” is an offer to that person.",
                  message:
                    "Tomorrow I have to tell Rafa he didn’t get the job. He can lead the Albany project instead.",
                })
              : t({
                  description:
                    "An example in a field: a conversation somebody has to have at work and what they can offer.",
                  message:
                    "Tomorrow I have to tell a customer their table is two weeks late. I can lend them one until then.",
                })
          }
          value={description}
        />
        {stop && (
          <p className="text-sm font-medium" role="alert">
            {describeStop(stop)}
          </p>
        )}
        <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>{t("Only you see it")}</QuietLine>
      </div>
    </TaskFrame>
  );
}
