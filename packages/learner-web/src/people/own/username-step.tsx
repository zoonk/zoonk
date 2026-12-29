"use client";

import { NAME_MAX_LENGTH } from "@zoonk/auth/name-rules";
import { useUsernameAvailability } from "@zoonk/core/auth/hooks/use-username-availability";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { UsernameField } from "@zoonk/learn/account/username-field";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { useFrameLearner } from "../../components/learner/learner-seed-provider";
import { LabeledField } from "./edit-sheet";
import { useOwnPage } from "./own-page-context";
import { saveUsernameAction, suggestUsernameAction } from "./username-actions";

/** Before publishing, for whoever left before the end of signing up: it asks for the same two. */
export function UsernameStep() {
  const t = useExtracted();
  const saveFailed = useChangeSaveFailed();
  const learner = useFrameLearner();
  const { page } = useOwnPage();
  const savedUsername = page.username ?? "";
  const { setUsername, status, username } = useUsernameAvailability(savedUsername);
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(page.name);
  const isRefused = status === "taken" || status === "invalid" || status === "checking";
  const isReady = Boolean(username && name.trim()) && !isRefused;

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
      const { data } = await safeAsync(() => untilNavigation(saveUsernameAction(username, name)));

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

        if (isReady && !isPending) {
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
      <DrawerContent className="flex flex-col gap-5 pt-2">
        {!page.name.trim() && (
          <LabeledField
            label={t({
              description: "[profile-or-buddy-name] Label for the learner’s profile name.",
              message: "Name",
            })}
            value={name}
          >
            {(field) => (
              <Input
                {...field}
                autoComplete="name"
                maxLength={NAME_MAX_LENGTH}
                onChange={(event) => setName(event.target.value)}
                value={name}
              />
            )}
          </LabeledField>
        )}
        <UsernameField
          hasPlus={learner.status === "ready" && learner.summary.tier === "plus"}
          onChange={setUsername}
          savedUsername={savedUsername}
          status={status}
          username={username}
        />
      </DrawerContent>
      <DrawerFooter>
        <Button busy={isPending} disabled={!isReady} size="lg" type="submit">
          {t("Continue")}
        </Button>
      </DrawerFooter>
    </form>
  );
}
