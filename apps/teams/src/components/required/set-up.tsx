"use client";

import { useChange } from "@/components/use-change";
import { setUpLawsAction } from "@/lib/actions/required-actions";
import { getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { carryGiving } from "./carried-giving";

/** Adds them to the company's list and opens them: one that people take here goes on to who gets it. */
export function useSetUp({
  cardIds,
  company,
  isGiving = false,
}: {
  cardIds: readonly string[];
  company: string;
  isGiving?: boolean;
}) {
  const router = useRouter();
  const { change, pending } = useChange();

  const setUp = () =>
    change(() => setUpLawsAction({ company, input: { cardIds: [...cardIds] } }), {
      onReady: ({ trainings }) => {
        const [only, ...others] = trainings;

        if (only && isGiving) {
          carryGiving(only.id);
        }

        router.push(
          only && others.length === 0
            ? getRequirementPath(company, only.id)
            : getRequiredPath(company),
        );
      },
    });

  return { pending, setUp };
}

export function SetUp({
  cardIds,
  company,
  hasCourse = true,
  isDisabled = false,
  isGiving = false,
}: {
  cardIds: readonly string[];
  company: string;
  /** Without one, the company only keeps who took it somewhere else. */
  hasCourse?: boolean;
  isDisabled?: boolean;
  /** One course that people take here, so its page goes on to who gets it. */
  isGiving?: boolean;
}) {
  const t = useExtracted();
  const { pending, setUp } = useSetUp({ cardIds, company, isGiving });

  const addsOne = hasCourse
    ? t({
        description: "A button. Adds the training on the page to the company's own.",
        message: "Set it up",
      })
    : t({
        description:
          "A button. Adds a training Zoonk has no course on to the company's list, to keep who took it somewhere else.",
        message: "Add it to your list",
      });

  const setsUp =
    cardIds.length > 1
      ? t({
          description: "A button. Adds the trainings listed on the page to the company's own.",
          message: "Set these up",
        })
      : addsOne;

  const words = isGiving
    ? t({
        description: "A button. Opens who gets a course, a conversation to practice or a language.",
        message: "Give it to…",
      })
    : setsUp;

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={pending} disabled={isDisabled || cardIds.length === 0} onClick={setUp}>
          {words}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
