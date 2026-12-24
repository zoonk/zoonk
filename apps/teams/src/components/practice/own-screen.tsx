"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { startOwnAction } from "./own-actions";
import { QuietLine } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";

const MAX_CHARACTERS = 1000;
const REACTIONS = ["quiet", "hurt", "angry", "expectsIt"] as const;
type Reaction = (typeof REACTIONS)[number];

function useReactionLabel() {
  const t = useExtracted();

  return (reaction: Reaction): string =>
    ({ angry: t("Angry"), expectsIt: t("They expect it"), hurt: t("Hurt"), quiet: t("Quiet") })[
      reaction
    ];
}

function useStopText() {
  const t = useExtracted();

  const byLaw = t(
    "This one needs words checked for your country, so we don’t make it up. Talk to whoever handles it at your company first.",
  );

  return (stop: string): string =>
    stop === "unclear" ? t("Say who you’re talking to and what about") : byLaw;
}

/** Something real, coming up. Two questions, and it's theirs alone. */
export function OwnScreen({ company }: { company: string }) {
  const t = useExtracted();
  const start = usePracticeAction();
  const label = useReactionLabel();
  const describeStop = useStopText();
  const aboutId = useId();
  const offerId = useId();
  const [description, setDescription] = useState("");
  const [offer, setOffer] = useState("");
  const [reaction, setReaction] = useState<Reaction>("quiet");
  const [stop, setStop] = useState<string | null>(null);

  function send() {
    setStop(null);

    start.run(async () => {
      const answer = await startOwnAction({
        company,
        description,
        offer,
        reaction,
        runId: crypto.randomUUID(),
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
        <TaskMainButton busy={start.isBusy} disabled={description.trim() === ""} onClick={send}>
          {t("Start")}
        </TaskMainButton>
      }
      headerTitle={t("Practice")}
    >
      <section className="flex flex-col gap-3">
        <h1 className="text-title text-balance">
          <label htmlFor={aboutId}>{t("What do you have coming up?")}</label>
        </h1>
        <Textarea
          autoFocus
          className="min-h-28"
          id={aboutId}
          maxLength={MAX_CHARACTERS}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t("Tomorrow I have to tell Rafa he didn’t get the job")}
          value={description}
        />
        {stop && (
          <p className="text-sm font-medium" role="alert">
            {describeStop(stop)}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="font-semibold">{t("How do you think they’ll take it?")}</h2>
        <div
          aria-label={t("How do you think they’ll take it?")}
          className="flex flex-wrap gap-2"
          role="radiogroup"
        >
          {REACTIONS.map((option) => (
            <button
              aria-checked={option === reaction}
              className={cn(
                "ring-border min-h-11 rounded-xl px-4 text-sm font-medium ring-1 outline-none ring-inset focus-visible:ring-[3px]",
                option === reaction && "ring-foreground ring-2",
              )}
              key={option}
              onClick={() => setReaction(option)}
              role="radio"
              type="button"
            >
              {label(option)}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <label className="font-semibold" htmlFor={offerId}>
          {t("What can you offer?")}
        </label>
        <Textarea
          className="min-h-24"
          id={offerId}
          maxLength={MAX_CHARACTERS}
          onChange={(event) => setOffer(event.target.value)}
          placeholder={t("Lead the Albany project. We talk about the role again in June")}
          value={offer}
        />
      </section>

      <QuietLine icon={<LockIcon aria-hidden="true" />}>{t("Only you see this")}</QuietLine>
    </TaskFrame>
  );
}
