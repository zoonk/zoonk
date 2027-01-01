"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useTransition } from "react";
import { useSecondStep } from "./second-step-provider";

type Answer<Read> = { data: Read; status: "ready" } | { status: string };

/**
 * Opens what's private once its page is open. The press that opened the page asked for it, and the second step still
 * stands before it.
 */
export function usePrivateRead<Read>({
  onRead,
  read,
}: {
  onRead: (data: Read) => void;
  read: () => Promise<Answer<Read>>;
}) {
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [isOpening, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const { data: answer } = await safeAsync(() => withSecondStep(read));

      if (answer && "data" in answer) {
        onRead(answer.data);
      } else if (answer?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  const openFirst = useEffectEvent(open);

  useEffect(() => {
    openFirst();
  }, []);

  return { isOpening, open };
}

/** In its place for whoever closed the second step. */
export function UnlockButton({ isOpening, open }: { isOpening: boolean; open: () => void }) {
  const t = useExtracted();

  return (
    <Button
      busy={isOpening}
      className="self-start"
      icon={<LockIcon aria-hidden="true" />}
      onClick={open}
      variant="outline"
    >
      {t({
        description: "[button] Asks for a code, and then shows what is private.",
        message: "Unlock",
      })}
    </Button>
  );
}
