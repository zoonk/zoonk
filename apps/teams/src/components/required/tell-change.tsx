"use client";

import { useChange } from "@/components/use-change";
import { tellLawChangeAction } from "@/lib/actions/required-actions";
import { getRequirementPath } from "@/lib/required-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** Gives what's new to whoever took the course before. */
export function TellChange({ company, trainingId }: { company: string; trainingId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          onClick={() =>
            change(() => tellLawChangeAction({ company, input: { trainingId } }), {
              onReady: () => router.push(getRequirementPath(company, trainingId)),
              refusals: {
                nothingNew: t({
                  description:
                    "Somebody pressed a button that another person pressed a moment ago.",
                  message: "Everybody was told already.",
                }),
              },
            })
          }
        >
          {t({
            description: "[button] Adds the training on the page to the company's own.",
            message: "Set it up",
          })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
