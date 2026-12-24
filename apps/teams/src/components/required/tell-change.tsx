"use client";

import { useChange } from "@/components/use-change";
import { tellLawChangeAction } from "@/lib/actions/required-actions";
import { getRequirementPath } from "@/lib/required-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { useExtracted } from "next-intl";

/** Gives what's new to whoever took the course before. */
export function TellChange({
  company,
  people,
  trainingId,
}: {
  company: string;
  people: number;
  trainingId: string;
}) {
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
          size="xl"
        >
          {t({
            description: "[button] Tells people who took a course what a law changed in it.",
            message: "{count, plural, one {Tell # person} other {Tell # people}}",
            values: { count: people },
          })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
