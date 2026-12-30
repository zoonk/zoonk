"use client";

import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { BanIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useUnblock } from "./use-unblock";

/** In the place of somebody's page, for whoever blocked them: it happened, and it can be undone. */
export function PersonBlocked({ name, username }: { name: string; username: string }) {
  const t = useExtracted();
  const { isPending, unblock } = useUnblock(username);

  return (
    <>
      <LearnPageBar back={{ href: "/learn" }} />
      <Page>
        <div className="flex flex-col gap-4 lg:flex-1 lg:items-center lg:justify-center lg:text-center">
          <BanIcon aria-hidden="true" className="text-muted-foreground size-6" />
          <h1 className="text-xl font-semibold tracking-tight wrap-anywhere">
            {t({
              description: "In the place of the page of somebody the reader blocked.",
              message: "You blocked {name}",
              values: { name },
            })}
          </h1>
        </div>
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={isPending} enter="off" onClick={unblock} type="button">
              {t("Undo")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      </Page>
    </>
  );
}
