"use client";

import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { Button } from "@zoonk/ui/components/button";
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
      <Page className="items-start gap-4">
        <BanIcon aria-hidden="true" className="text-muted-foreground size-6" />
        <h1 className="text-xl font-semibold tracking-tight wrap-anywhere">
          {t({
            description: "In the place of the page of somebody the reader blocked.",
            message: "You blocked {name}",
            values: { name },
          })}
        </h1>
        <Button busy={isPending} onClick={unblock} size="lg" variant="outline">
          {t("Undo")}
        </Button>
      </Page>
    </>
  );
}
