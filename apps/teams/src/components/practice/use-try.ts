"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { useChange } from "@/components/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { holdMicrophone, releaseMicrophone } from "./held-call";
import { trySituationAction } from "./try-actions";

/** Whoever writes one talks to them first. Nobody else sees it, and it counts for nothing. */
export function useTry({ company, situationId }: { company: string; situationId: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const { limitFull, paused, tooMany } = useCourseRefusals();
  const router = useRouter();

  async function talk(channel: "chat" | "phone") {
    if (channel === "phone") {
      await holdMicrophone();
    }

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

  return { isBusy: pending, talk: (channel: "chat" | "phone") => void talk(channel) };
}
