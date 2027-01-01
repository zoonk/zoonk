"use client";

import { callFamilyAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { safeAsync } from "@zoonk/utils/error";
import { type Phone } from "./next-phone";
import { useCaseReasons } from "./use-case-reasons";

/**
 * Calls one of a child's adults once it's theirs to call, so two people never ring the same one. Where somebody else
 * was first, nothing dials and the page shows who.
 */
export function useCall({ absenceId, personId }: Pick<WaitingAbsence, "absenceId" | "personId">) {
  const { change, pending } = useChange(useCaseReasons());

  const call = ({ adultId, number }: Phone, onAnswered?: () => void) => {
    if (pending) {
      return;
    }

    change(async () => {
      const { data, error } = await safeAsync(() =>
        callFamilyAction({ absenceId, adultId, personId }),
      );

      onAnswered?.();

      // With no connection nobody hears of the call, and a missing child's family is called all the same.
      if (error || data.status === "ready") {
        globalThis.location.assign(`tel:${number}`);
      }

      if (error) {
        throw error;
      }

      return data;
    });
  };

  return { call, pending };
}
