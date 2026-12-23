"use client";

import { publishEditAction } from "@zoonk/dashboard/changes/change-actions";
import { usePublish } from "@zoonk/dashboard/changes/use-publish";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Puts a problem a visitor brought where every visitor sees it, or takes it off again. */
export function ProblemOnPageBar({ onPage, problemId }: { onPage: boolean; problemId: string }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  const change = () =>
    publish({
      message: onPage ? t("It’s off your page") : t("It’s on your page"),
      save: () =>
        publishEditAction({
          id: problemId,
          model: "BrandProblem",
          set: { onPage: !onPage },
          was: { onPage },
        }),
    });

  return (
    <BottomBar>
      <BottomBarActions>
        {onPage ? (
          <Button busy={publishing} onClick={change} size="lg" variant="outline">
            {t("Take off your page")}
          </Button>
        ) : (
          <EnterButton busy={publishing} onClick={change}>
            {t("Show on your page")}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
