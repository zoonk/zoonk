"use client";

import { type SessionKind, leaveDevice } from "@/lib/leave-device";
import { wait } from "@/lib/wait";
import { keepDay } from "@/offline/kept-day";
import { loadUnsent } from "@/offline/load-unsent";
import { listWaitingRooms, sendWaitingRooms } from "@/offline/phone-rooms";
import { listWaitingClasses, sendWaitingRolls } from "@/offline/waiting-rolls";
import { listSheetClasses, sendWaitingSheets } from "@/offline/waiting-sheets";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MOST_WAIT_MS = 3000;

/**
 * Read first, since somebody may leave before the page has read what an earlier one kept. The school says who's
 * leaving: the day on a shared device may still be the last person's.
 */
async function sendUnsent(): Promise<void> {
  await loadUnsent(await keepDay());
  await Promise.all([sendWaitingRolls(), sendWaitingRooms(), sendWaitingSheets()]);
}

/** Logs out once what this phone still holds was sent. `dialog` says what wasn't, and goes on the page. */
export function useLeaving({
  isEverywhere = false,
  kind,
}: {
  isEverywhere?: boolean;
  kind: SessionKind;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const [unsent, setUnsent] = useState<string[]>([]);

  const leaveNow = async () => {
    const { error } = await safeAsync(() =>
      leaveDevice({
        isEverywhere,
        kind,
        next: getPathname({ href: kind === "student" ? "/student" : "/", locale }),
      }),
    );

    if (error) {
      onFailed();
    }
  };

  const leave = async () => {
    // On a line that carries nothing, whoever has the phone next would find the app still open.
    await Promise.race([sendUnsent(), wait(MOST_WAIT_MS)]);

    const left = [
      ...new Set([...listWaitingClasses(), ...listWaitingRooms(), ...listSheetClasses()]),
    ];

    setUnsent(left);

    if (left.length === 0) {
      await leaveNow();
    }
  };

  const dialog = (
    <AlertDialog onOpenChange={(open) => !open && setUnsent([])} open={unsent.length > 0}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Not everything is sent yet")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "What you did with {names} is only on this device. Log in here again within two days and it’s sent.",
              { names: unsent.join(", ") },
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Stay")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void leaveNow()}>{t("Log out")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { dialog, leave };
}
