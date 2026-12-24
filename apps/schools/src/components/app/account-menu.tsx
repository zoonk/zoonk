"use client";

import { type SessionKind, leaveDevice } from "@/lib/leave-device";
import { wait } from "@/lib/wait";
import { listWaitingRooms, sendWaitingRooms } from "@/offline/phone-rooms";
import { listWaitingClasses, sendWaitingRolls } from "@/offline/waiting-rolls";
import { listSheetClasses, sendWaitingSheets } from "@/offline/waiting-sheets";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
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
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { SmileIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps, useState } from "react";
import { LazyBuddyDialog } from "../buddy/lazy-buddy-dialog";
import { type SchoolBuddy } from "../buddy/school-buddy";
import { TalkMenuItem } from "../safety/talk-menu";
import { HelpMenuItem } from "./help-link";
import { SettingsMenuItem } from "./settings-link";

const MOST_WAIT_MS = 3000;

type Props = {
  at: "bar" | "side";
  hasSettings: boolean;
  kind: SessionKind;
  /** `personId` is null for an adult, who is an account and no school's person. */
  person: ComponentProps<typeof PlaceSideAccount>["person"] & {
    buddy: SchoolBuddy | null;
    personId: string | null;
  };
};

export function AccountMenu({ at, hasSettings, kind, person }: Props) {
  const t = useExtracted();
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;
  const [unsent, setUnsent] = useState<string[]>([]);
  const [isPicking, setIsPicking] = useState(false);

  const leave = async () => {
    const { error } = await safeAsync(() =>
      leaveDevice({
        kind,
        next: getPathname({ href: kind === "student" ? "/student" : "/", locale }),
      }),
    );

    if (error) {
      onFailed();
    }
  };

  const sendThenLeave = async () => {
    // On a line that carries nothing, whoever has the phone next would find the app still open.
    await Promise.race([
      Promise.all([sendWaitingRolls(), sendWaitingRooms(), sendWaitingSheets()]),
      wait(MOST_WAIT_MS),
    ]);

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
        {kind === "student" && (
          <>
            <DropdownMenuItem onClick={() => setIsPicking(true)}>
              <SmileIcon aria-hidden="true" />
              {t("Your buddy")}
            </DropdownMenuItem>
            <TalkMenuItem />
          </>
        )}
        {hasSettings && <SettingsMenuItem />}
        {kind === "adult" && <HelpMenuItem />}
      </Account>
      {isPicking && person.personId && (
        <LazyBuddyDialog
          buddy={person.buddy}
          onClose={() => setIsPicking(false)}
          personId={person.personId}
        />
      )}
      <AlertDialog onOpenChange={(open) => !open && setUnsent([])} open={unsent.length > 0}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Not everything is sent yet")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "What you did with {names} is only on this phone. Log in here again within two days and it’s sent.",
                { names: unsent.join(", ") },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Stay")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void leave()}>{t("Log out")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
