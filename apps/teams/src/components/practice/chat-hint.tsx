"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { LightbulbIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useState, useTransition } from "react";
import { hintAction } from "./try-actions";

/** One hint for somebody stuck, only when they ask. It goes with their next line. */
export function useChatHint({
  company,
  name,
  runId,
}: {
  company: string;
  name: string;
  runId: string;
}) {
  const t = useExtracted();
  const showFailed = useChangeSaveFailed();
  const [hint, setHint] = useState<string | null>(null);
  const [isAsking, startAsking] = useTransition();

  const forget = useCallback(() => setHint(null), []);

  const ask = () =>
    startAsking(async () => {
      const { data: answer } = await safeAsync(() => hintAction({ company, runId }));

      if (!answer || "isFailed" in answer) {
        showFailed();
      } else {
        setHint(
          answer.goal ??
            t({
              description:
                "A hint in a practice by chat. {name} is the invented person somebody practices with, such as Diane.",
              message: "Answer what {name} just said",
              values: { name },
            }),
        );
      }
    });

  return { ask, forget, hint, isAsking };
}

export function HintButton({ isBusy, onAsk }: { isBusy: boolean; onAsk: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t({
        description:
          "[call-hints] The control that reveals suggested phrases during a practice call.",
        id: "callHintsHelp",
        message: "Help",
      })}
      busy={isBusy}
      className="[--control-size:--spacing(12)]"
      edge="start"
      icon={<LightbulbIcon aria-hidden="true" />}
      onClick={onAsk}
      size="icon"
      type="button"
      variant="ghost"
    />
  );
}

export function HintLine({ hint }: { hint: string }) {
  return (
    <p className="flex items-center gap-2 text-sm font-medium" role="status">
      <LightbulbIcon aria-hidden="true" className="size-4 shrink-0" />
      {hint}
    </p>
  );
}
