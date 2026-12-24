"use client";

import { forgetPerson, listWaitingClasses, sendWaitingRolls } from "@/offline/waiting-rolls";
import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { useExtracted } from "next-intl";
import { type ComponentProps, useState } from "react";
import { SettingsMenuItem } from "./settings-link";

type Props = Pick<ComponentProps<typeof PlaceSideAccount>, "person"> & {
  at: "bar" | "side";
  hasSettings: boolean;
};

async function leave() {
  await forgetPerson();
  await logout();
}

export function AccountMenu({ at, hasSettings, person }: Props) {
  const t = useExtracted();
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;
  const [unsent, setUnsent] = useState<string[]>([]);

  const sendThenLeave = async () => {
    await sendWaitingRolls();
    const left = listWaitingClasses();
    setUnsent(left);

    if (left.length === 0) {
      await leave();
    }
  };

  return (
    <>
      <Account onLogout={() => void sendThenLeave()} person={person}>
        {hasSettings && <SettingsMenuItem />}
      </Account>
      <AlertDialog onOpenChange={(open) => !open && setUnsent([])} open={unsent.length > 0}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Attendance isn’t sent yet")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("{names} is only on this phone. Logging out deletes it.", {
                names: unsent.join(", "),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Stay")}</AlertDialogCancel>
            <AlertDialogAction enter="off" onClick={() => void leave()} variant="destructive">
              {t("Log out")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
