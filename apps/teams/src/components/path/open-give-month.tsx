"use client";

import { type GiveChoices, openGiveAction } from "@/components/give/give-actions";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GiveMonthSheet } from "./give-month";

function useGiveMonth(
  props: Pick<React.ComponentProps<typeof GiveMonthSheet>, "company" | "path" | "today">,
) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [targets, setTargets] = useState<GiveChoices["targets"] | null>(null);

  const open = async () => {
    setIsOpen(true);
    const { data: answer } = await safeAsync(() => openGiveAction({ company: props.company }));

    if (answer?.status === "ready") {
      setTargets(answer.data.targets);
      return;
    }

    setIsOpen(false);
    showErrorToast(t("Something went wrong. Try again."));
  };

  return {
    label: t({
      description: "A button. Opens who gets a course, a conversation to practice or a language.",
      message: "Give it to…",
    }),
    open,
    sheet: isOpen && (
      <GiveMonthSheet {...props} onClose={() => setIsOpen(false)} targets={targets} />
    ),
  };
}

export function GiveMonth(props: Parameters<typeof useGiveMonth>[0]) {
  const { label, open, sheet } = useGiveMonth(props);

  return (
    <>
      <Button onClick={open} size="bar" variant="outline">
        {label}
      </Button>
      {sheet}
    </>
  );
}
