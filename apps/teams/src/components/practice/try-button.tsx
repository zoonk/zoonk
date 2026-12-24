"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { useChange } from "@/components/use-change";
import { getFirstName } from "@/lib/first-name";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { MessageCircleIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { holdMicrophone, releaseMicrophone } from "./held-call";
import { trySituationAction } from "./try-actions";

/** Talks to the person on this page, as whoever gets it will. Nobody else sees it, and it counts for nothing. */
export function TryButton({
  byPhone,
  company,
  person,
  situationId,
}: {
  /** Out loud where calls are on, and in writing otherwise. */
  byPhone: boolean;
  company: string;
  person: string;
  situationId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const { limitFull, paused, tooMany } = useCourseRefusals();
  const router = useRouter();

  async function talk() {
    if (byPhone) {
      await holdMicrophone();
    }

    const channel = byPhone ? "phone" : "chat";

    const start = async () => {
      const { data: tried } = await safeAsync(() =>
        trySituationAction({ channel, company, isHard: false, situationId }),
      );

      if (tried?.status !== "ready") {
        releaseMicrophone();
      }

      return tried ?? ({ status: "notFound" } as const);
    };

    change(start, {
      onReady: ({ href }) => router.push(href),
      refusals: {
        full: limitFull,
        noPlan: t("Your company needs a plan to practice with an AI."),
        paused,
        talkedToday: t("That’s all the talking for today. You can still practice by chat."),
        tooMany,
      },
    });
  }

  return (
    <Button
      busy={pending}
      icon={byPhone ? <PhoneIcon aria-hidden="true" /> : <MessageCircleIcon aria-hidden="true" />}
      onClick={() => void talk()}
      size="xl"
      variant="outline"
    >
      {t({
        description: "[button] Starts a call or a chat with an invented person, such as Diane.",
        message: "Talk to {name}",
        values: { name: getFirstName(person) },
      })}
    </Button>
  );
}
