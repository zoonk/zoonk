"use client";

import { getAbsencePath } from "@/lib/absence-paths";
import { callFamilyAction } from "@/lib/message-actions";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { type Phone } from "./next-phone";

/** Whether what's in their hand can call. A computer opens the page, where the number is large. */
const canCall = () => globalThis.matchMedia("(hover: none) and (pointer: coarse)").matches;

/**
 * Calls the next adult from the child's own page, so whoever comes back from the phone lands on what they said. On a
 * phone the press also dials.
 */
export function CallLink({
  absence: { absenceId, personId },
  className,
  phone: { adultId, name, number },
  schoolId,
}: {
  absence: Pick<WaitingAbsence, "absenceId" | "personId">;
  className?: string;
  phone: Phone;
  schoolId: string;
}) {
  const t = useExtracted();

  return (
    <EnterLink
      className={className}
      href={getAbsencePath({ absenceId, schoolId })}
      onClick={() => {
        if (canCall()) {
          void callFamilyAction({ absenceId, adultId, personId });
          globalThis.location.assign(`tel:${number}`);
        }
      }}
      size="lg"
    >
      {t({
        description: "[button] Calls one of the adults of a child nobody has heard from.",
        message: "Call {name}",
        values: { name },
      })}
    </EnterLink>
  );
}
