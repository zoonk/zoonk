"use client";

import { getFirstName } from "@/lib/first-name";
import { Button } from "@zoonk/ui/components/button";
import { MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { trySituationAction } from "./try-actions";
import { usePracticeAction } from "./use-practice-action";

/** Talks to the person on this page, as whoever gets it will. Nobody else sees it, and it counts for nothing. */
export function TryButton({
  company,
  person,
  situationId,
}: {
  company: string;
  person: string;
  situationId: string;
}) {
  const t = useExtracted();
  const start = usePracticeAction();

  return (
    <Button
      busy={start.isBusy}
      icon={<MessageCircleIcon aria-hidden="true" />}
      onClick={() =>
        start.run(() =>
          trySituationAction({ channel: "chat", company, isHard: false, situationId }),
        )
      }
      size="xl"
      variant="outline"
    >
      {t({
        description: "[button] Starts a chat with an invented person, such as Diane.",
        message: "Talk to {name}",
        values: { name: getFirstName(person) },
      })}
    </Button>
  );
}
