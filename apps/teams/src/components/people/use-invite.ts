import { useChange } from "@/components/use-change";
import { inviteAgainAction } from "@/lib/actions/company-actions";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** One person's invitation, leaving now. */
export function useInvite(company: string, personId: string) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const invite = () =>
    change(() => inviteAgainAction(company, personId), {
      onReady: () => showSuccessToast(t("Their invitation is on its way")),
      refusals: {
        alreadyIn: t({
          description: "Somebody was invited again who already joined the company.",
          message: "They’re already in.",
        }),
        invitedToday: t({
          description: "Somebody was invited again twice on one day.",
          message: "You invited them today. Ask them to look in their spam.",
        }),
      },
    });

  return { invite, pending };
}
