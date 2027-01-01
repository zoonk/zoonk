"use client";

import { type TownInvited } from "@zoonk/core/schools/town/invite-leaders";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** As many lines as a short message holds. */
const MOST_NAMED = 3;

/** Says which pasted lines are of no school here, for the office to type in. */
export function useSayUnplaced() {
  const t = useExtracted();

  return (unplaced: readonly string[]) => {
    if (unplaced.length > 0) {
      showErrorToast(
        t({
          description:
            "After somebody pasted principals from a spreadsheet: these lines are of no school on this page.",
          message:
            "{count, plural, one {We couldn’t tell which school this is for: {lines}} other {We couldn’t tell which schools these # are for: {lines}}}",
          values: {
            count: unplaced.length,
            lines: [
              ...unplaced.slice(0, MOST_NAMED),
              ...(unplaced.length > MOST_NAMED ? ["…"] : []),
            ].join(" · "),
          },
        }),
      );
    }
  };
}

/** Says how the invitations went, and answers whether every one of them did. */
export function useSayInvited() {
  const t = useExtracted();

  return ({
    emailed,
    invited,
    skipped,
  }: {
    emailed: number;
    invited: readonly TownInvited[];
    skipped: readonly string[];
  }): boolean => {
    const failed = invited.filter(({ sent }) => sent === "failed");

    if (failed.length > 0) {
      showErrorToast(
        t("We couldn’t email {names}. Try again.", {
          names: failed.map(({ name }) => name).join(", "),
        }),
      );

      return false;
    }

    if (skipped.length > 0) {
      showErrorToast(
        t(
          "{count, plural, one {# school already has somebody. They invite the rest.} other {# schools already have somebody. They invite the rest.}}",
          { count: skipped.length },
        ),
      );

      return false;
    }

    if (emailed > 0) {
      showSuccessToast(
        t("{count, plural, one {# invitation sent} other {# invitations sent}}", {
          count: emailed,
        }),
      );
    }

    return true;
  };
}
