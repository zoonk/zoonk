"use client";

import { useChange } from "@/components/use-change";
import { sayStillRightAction } from "@/lib/actions/keep-right-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getDraftPath } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { useExtracted } from "next-intl";

/** Yes, or on to changing it for whoever writes. */
export function StillRightBar({
  canChange,
  company,
  trainingId,
}: {
  canChange: boolean;
  company: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <BottomBar>
      <BottomBarActions
        secondary={
          canChange && (
            <LearnLink
              className={buttonVariants({ size: "xl", variant: "outline" })}
              href={getDraftPath({ company, trainingId })}
            >
              {t({
                description: "Changes a course by saying what to change.",
                message: "Change it",
              })}
            </LearnLink>
          )
        }
      >
        <EnterButton
          busy={pending}
          onClick={() =>
            change(() => sayStillRightAction({ company, input: { trainingId } }), {
              onReady: () => router.push(getCompanyPath(company)),
            })
          }
          size="xl"
        >
          {t({
            description: "[button] What a course teaches is still true.",
            message: "It’s still right",
          })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
