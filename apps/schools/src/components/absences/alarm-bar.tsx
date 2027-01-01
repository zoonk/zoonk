"use client";

import { getAbsencePath, getAbsencesPath } from "@/lib/absence-paths";
import { lookForAlarmsAction } from "@/lib/message-actions";
import { type seeAlarms } from "@zoonk/core/schools/absences/see-alarms";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted, useFormatter } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { type z } from "zod";
import { useRing } from "./use-ring";

type Alarms = z.output<typeof seeAlarms.output>["alarms"];

const LOOK_AGAIN_MS = 15_000;
const FACE = 32;
const MOST_FACES = 3;

/**
 * A child whose family didn't know they're missing, on every page of whoever answers for the school. It rings
 * until somebody takes it, since the office may be on another call with this open behind it.
 */
export function AlarmBar({ first, schoolId }: { first: Alarms; schoolId: string }) {
  const t = useExtracted();
  const format = useFormatter();
  const router = useRouter();
  const path = usePathname();
  const [read, setRead] = useState(first);
  const [alarms, setAlarms] = useState(first);

  // Whoever finds the child reads the page again, and the bar has to go with it.
  if (read !== first) {
    setRead(first);
    setAlarms(first);
  }

  const isRinging = alarms.some(({ isTaken }) => !isTaken);

  useRing(isRinging);

  const look = useEffectEvent(async () => {
    const { data } = await safeAsync(() => lookForAlarmsAction(schoolId));

    if (data) {
      const isChanged =
        data.alarms.length !== alarms.length ||
        data.alarms.some((found) => alarms.every(({ absenceId }) => absenceId !== found.absenceId));

      setAlarms(data.alarms);

      if (isChanged) {
        router.refresh();
      }
    }
  });

  // It looks with the tab behind another one too: that's when it matters most.
  useEffect(() => {
    const timer = globalThis.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => globalThis.clearInterval(timer);
  }, []);

  // Their own page says it whole, and so does one that has every missing child on a cover. It rings there all the same.
  const shown = alarms.filter(({ absenceId }) => !path.includes(absenceId));
  const [only] = shown.length === 1 ? shown : [];

  return (
    shown.length > 0 && (
      <section
        className="bg-warning text-foreground sticky top-0 z-40 -mx-(--page-gutter) flex items-center gap-3 px-(--page-gutter) py-3 dark:text-black [body:has([data-slot=missing-covers])_&]:hidden"
        data-slot="alarm-bar"
        role="alert"
      >
        {shown.slice(0, MOST_FACES).map(({ absenceId, name, personId }) => (
          <PersonFace isNamed key={absenceId} person={{ id: personId, name }} size={FACE} />
        ))}
        <span className="min-w-0 flex-1 text-base font-semibold wrap-anywhere">
          {t({
            description:
              "A child, or several, isn't at school and the family didn't know. Nobody knows where they are.",
            message: "{count, plural, one {Where is {names}?} other {Where are {names}?}}",
            values: {
              count: shown.length,
              names: format.list(
                shown.map(({ className, name }) => (className ? `${name} (${className})` : name)),
              ),
            },
          })}
        </span>
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- The alarm over every page, with its own way on. */}
        <EnterLink
          className="shrink-0"
          href={
            only
              ? getAbsencePath({ absenceId: only.absenceId, schoolId })
              : getAbsencesPath(schoolId)
          }
          size="lg"
        >
          {t({
            description:
              "[button] Under “Where is Omar?”: opens what's known of a child nobody has heard from.",
            message: "Find out",
          })}
        </EnterLink>
      </section>
    )
  );
}
