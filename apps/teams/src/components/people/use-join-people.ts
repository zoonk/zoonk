"use client";

import { useChange } from "@/components/use-change";
import { joinPeopleAction, tellPeopleApartAction } from "@/lib/actions/company-actions";
import { getPersonPath } from "@/lib/lead-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** `listedId` has nobody behind the name yet, and `personId` logged in. */
type Pair = { listedId: string; personId: string };

export function useJoinPeople({ company, openId }: { company: string; openId?: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const refusals = {
    areTwo: t("Both of them logged in, so they stay two people."),
    ownersOnly: t("Only an owner can change an owner."),
  };

  return {
    join: (pair: Pair, onDone?: () => void) =>
      change(() => joinPeopleAction(company, pair), {
        onReady: ({ personId }) => {
          onDone?.();
          showSuccessToast(t("They’re one person now"));

          // The page of the one that's gone has nobody on it.
          if (openId && openId !== personId) {
            router.replace(getPersonPath(company, personId));
          }
        },
        refusals,
      }),
    pending,
    tellApart: (pair: Pair) => change(() => tellPeopleApartAction(company, pair), { refusals }),
  };
}
