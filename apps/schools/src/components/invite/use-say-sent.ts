"use client";

import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** Says how many invitations went by email, or whose didn't. */
export function useSaySent() {
  const t = useExtracted();

  return ({ sent, unsent }: { sent: number; unsent: string[] }) => {
    if (unsent.length > 0) {
      showErrorToast(t("We couldn’t email {names}. Try again.", { names: unsent.join(", ") }));
    } else if (sent > 0) {
      showSuccessToast(
        t("{count, plural, one {# invitation sent} other {# invitations sent}}", { count: sent }),
      );
    }
  };
}
