"use client";

import { useUsernameAvailability } from "@zoonk/core/auth/hooks/use-username-availability";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { UsernameField } from "@zoonk/learn/account/username-field";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter, DrawerTitle } from "@zoonk/ui/components/drawer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useTransition } from "react";
import { useFrameLearner } from "../../components/learner/learner-seed-provider";
import { saveUsernameAction, suggestUsernameAction } from "./username-actions";

/** Before publishing, for whoever has no username: a public page's address needs one. */
export function UsernameStep() {
  const t = useExtracted();
  const saveFailed = useChangeSaveFailed();
  const learner = useFrameLearner();
  const { setUsername, status, username } = useUsernameAvailability();
  const [isPending, startTransition] = useTransition();
  const isRefused = status === "taken" || status === "invalid" || status === "checking";

  const suggest = useEffectEvent((suggestion: string) => {
    if (!username && suggestion) {
      setUsername(suggestion);
    }
  });

  useEffect(() => {
    void safeAsync(() => suggestUsernameAction()).then(({ data }) => suggest(data ?? ""));
  }, []);

  const save = () =>
    startTransition(async () => {
      const { data } = await safeAsync(() => untilNavigation(saveUsernameAction(username)));

      if (data === "taken") {
        showErrorToast(t("{username} is already taken", { username }));
      } else if (data !== LEFT && data !== "saved") {
        saveFailed();
      }
    });

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();

        if (username && !isRefused && !isPending) {
          save();
        }
      }}
    >
      <SheetHeader>
        <DrawerTitle>
          {t({
            description:
              "To somebody with no username, before their page is public: its address needs one.",
            message: "Choose your address",
          })}
        </DrawerTitle>
      </SheetHeader>
      <DrawerContent className="pt-2">
        <UsernameField
          hasPlus={learner.status === "ready" && learner.summary.tier === "plus"}
          onChange={setUsername}
          savedUsername=""
          status={status}
          username={username}
        />
      </DrawerContent>
      <DrawerFooter>
        <Button busy={isPending} disabled={!username || isRefused} size="lg" type="submit">
          {t("Continue")}
        </Button>
      </DrawerFooter>
    </form>
  );
}
