"use client";

import { getAbsencePath } from "@/lib/absence-paths";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { type Phone } from "./next-phone";
import { useCall } from "./use-call";

/** Whether what's in their hand can call. A computer opens the page, where the number is large. */
const canCall = () => globalThis.matchMedia("(hover: none) and (pointer: coarse)").matches;

/**
 * Calls the next adult from the child's own page, so whoever comes back from the phone lands on what they said. On a
 * phone the press also dials.
 */
export function CallLink({
  absence: { absenceId, personId },
  className,
  phone,
  schoolId,
}: {
  absence: Pick<WaitingAbsence, "absenceId" | "personId">;
  className?: string;
  phone: Phone;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { call, pending } = useCall({ absenceId, personId });
  const href = getAbsencePath({ absenceId, schoolId });

  return (
    <EnterLink
      busy={pending}
      className={className}
      href={href}
      onClick={(event) => {
        if (canCall()) {
          event.preventDefault();
          call(phone, () => router.push(href));
        }
      }}
      size="lg"
    >
      {t({
        description:
          "[phone-call] Calls one of the adults of a child nobody has heard from. After the name, who they are to the child.",
        id: "callAdult",
        message:
          "{relation, select, aunt {Call {name}, aunt} father {Call {name}, father} grandfather {Call {name}, grandfather} grandmother {Call {name}, grandmother} guardian {Call {name}, guardian} mother {Call {name}, mother} uncle {Call {name}, uncle} other {Call {name}, {relation}}}",
        values: { name: phone.name, relation: phone.relation },
      })}
    </EnterLink>
  );
}
