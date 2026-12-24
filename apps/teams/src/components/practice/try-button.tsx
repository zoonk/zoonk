"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { useChange } from "@/components/use-change";
import { getFirstName } from "@/lib/first-name";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { trySituationAction } from "./try-actions";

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
  const { change, pending } = useChange();
  const { limitFull, paused, tooMany } = useCourseRefusals();
  const router = useRouter();

  return (
    <Button
      busy={pending}
      icon={<MessageCircleIcon aria-hidden="true" />}
      onClick={() =>
        change(() => trySituationAction({ channel: "chat", company, isHard: false, situationId }), {
          onReady: ({ href }) => router.push(href),
          refusals: {
            full: limitFull,
            noPlan: t("Your company needs a plan to practice by chat."),
            paused,
            tooMany,
          },
        })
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
