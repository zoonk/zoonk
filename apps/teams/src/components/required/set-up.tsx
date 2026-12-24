"use client";

import { useChange } from "@/components/use-change";
import { setUpLawsAction } from "@/lib/actions/required-actions";
import { getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { useExtracted } from "next-intl";

/** Puts these laws on the company's list. One opens its own page, where what only the company can say goes. */
export function SetUp({
  cardIds,
  company,
  isDisabled = false,
}: {
  cardIds: readonly string[];
  company: string;
  /** Something else is being saved. */
  isDisabled?: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const setUp = () =>
    change(() => setUpLawsAction({ company, input: { cardIds: [...cardIds] } }), {
      onReady: ({ trainings }) => {
        const [only, ...others] = trainings;

        router.push(
          only && others.length === 0
            ? getRequirementPath(company, only.id)
            : getRequiredPath(company),
        );
      },
      refusals: {
        notWritten: t({
          description: "Somebody asked for a course on a law that we haven't finished writing.",
          message: "We’re still writing that course.",
        }),
      },
    });

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          disabled={isDisabled || cardIds.length === 0}
          onClick={setUp}
          size="xl"
        >
          {cardIds.length > 1
            ? t({
                description: "[button] Adds the trainings listed on the page to the company's own.",
                message: "Set these up",
              })
            : t({
                description: "[button] Adds the training on the page to the company's own.",
                message: "Set it up",
              })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
