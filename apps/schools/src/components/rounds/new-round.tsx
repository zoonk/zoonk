"use client";

import { draftRoundAction } from "@/lib/rounds/round-actions";
import { getRoundPath } from "@/lib/rounds/round-paths";
import { useChange } from "@/lib/use-change";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRoundReasons } from "./use-round-reasons";

/** Starts a test for many classes, or goes back to the one being made. */
export function NewRound({ schoolId, timeZone }: { schoolId: string; timeZone: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const { change, pending } = useChange(useRoundReasons());

  const start = () => {
    const today = getIsoDay({ now: new Date(), timeZone });

    const title = t({
      description:
        "What a test for many classes is called at first. {month} is a whole month's name.",
      message: "{month} test",
      values: {
        month: formatIsoDate({
          isoDate: today,
          locale,
          role: "sentenceMonth",
          today,
          year: "never",
        }),
      },
    });

    change(() => draftRoundAction({ schoolId, title }), {
      onDone: ({ roundId }) => router.push(getRoundPath(roundId)),
    });
  };

  return (
    <Button
      aria-label={t({
        description: "[button] Starts a test for many classes at once.",
        message: "New test",
      })}
      busy={pending}
      onClick={start}
      size="icon-lg"
      variant="outline"
    >
      <PlusIcon aria-hidden="true" />
    </Button>
  );
}
