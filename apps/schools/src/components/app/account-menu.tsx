"use client";

import { leaveSchool } from "@/lib/leave-device";
import { forgetRooms, listWaitingRooms, sendWaitingRooms } from "@/offline/phone-rooms";
import { forgetPerson, listWaitingClasses, sendWaitingRolls } from "@/offline/waiting-rolls";
import { forgetSheets, listSheetClasses, sendWaitingSheets } from "@/offline/waiting-sheets";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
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
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { type ComponentProps, useState } from "react";
import { TalkMenuItem } from "../safety/talk-menu";
import { HelpMenuItem } from "./help-link";
import { SettingsMenuItem } from "./settings-link";

type Props = Pick<ComponentProps<typeof PlaceSideAccount>, "person"> & {
  at: "bar" | "side";
  hasSettings: boolean;
  /** A child's and a family's session is this app's own, and an adult's is Zoonk's. */
  kind: "adult" | "family" | "student";
};

async function leaveAdult() {
  forgetRooms();
  forgetSheets();
  await forgetPerson();
  await logout();
}

export function AccountMenu({ at, hasSettings, kind, person }: Props) {
  const t = useExtracted();
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;
  const [unsent, setUnsent] = useState<string[]>([]);

  const leave = async () => {
    const { error } = await safeAsync(() =>
      kind === "adult"
        ? leaveAdult()
        : leaveSchool(getPathname({ href: kind === "student" ? "/student" : "/", locale })),
    );

    if (error) {
      onFailed();
    }
  };

  const sendThenLeave = async () => {
    await Promise.all([sendWaitingRolls(), sendWaitingRooms(), sendWaitingSheets()]);

    const left = [
      ...new Set([...listWaitingClasses(), ...listWaitingRooms(), ...listSheetClasses()]),
    ];

    setUnsent(left);

    if (left.length === 0) {
      await leave();
    }
  };

  return (
    <>
      <Account onLogout={() => void sendThenLeave()} person={person}>
        {kind === "student" && <TalkMenuItem />}
        {hasSettings && <SettingsMenuItem />}
        {kind === "adult" && <HelpMenuItem />}
      </Account>
      <AlertDialog onOpenChange={(open) => !open && setUnsent([])} open={unsent.length > 0}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Not everything is sent yet")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("What you did with {names} is only on this phone. Logging out deletes it.", {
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
