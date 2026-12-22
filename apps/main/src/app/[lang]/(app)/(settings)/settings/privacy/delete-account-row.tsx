"use client";

import { rememberAccountDeleted } from "@/app/[lang]/account-deleted-toast";
import { SettingRow } from "@zoonk/learn/_components/setting-rows";
import { forgetDeletedSession } from "@zoonk/learner-web/lib/forget-deleted-session";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { InputError } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SignInAgainDialog } from "../../_components/sign-in-again-dialog";
import { deleteAccountAction } from "./delete-account-action";

const DELETE_BUTTON_CLASS =
  "text-destructive-text border-destructive/40 hover:bg-destructive/10 hover:text-destructive-text";

async function leaveDeletedAccount(here: () => boolean) {
  await safeAsync(forgetDeletedSession);

  rememberAccountDeleted();

  if (here()) {
    globalThis.location.assign("/");
  } else {
    globalThis.location.reload();
  }
}

/**
 * A row of Privacy's "Your data" list. `plusNotice` says what happens to the learner's Plus,
 * which the server reads.
 */
export function DeleteAccountRow({
  plusNotice,
  userId,
}: {
  plusNotice: React.ReactNode;
  userId: string;
}) {
  const t = useExtracted();
  const [isPending, setIsPending] = useState(false);
  const [asksLogin, setAsksLogin] = useState(false);
  const [failed, setFailed] = useState(false);

  const deleteAccount = async () => {
    const here = currentVisit();
    setIsPending(true);
    setFailed(false);

    try {
      const { data } = await safeAsync(() => deleteAccountAction(userId));
      const outcome = data ?? "failed";

      if (outcome === "deleted") {
        await leaveDeletedAccount(here);
        return;
      }

      if (!here()) {
        return;
      }

      if (outcome === "otherAccount") {
        globalThis.location.reload();
        return;
      }

      if (outcome === "signInAgain") {
        setAsksLogin(true);
        return;
      }

      setFailed(true);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <AlertDialog onOpenChange={(open) => !open && setFailed(false)}>
        <SettingRow label={t("Your account")}>
          <AlertDialogTrigger
            aria-label={t("Delete account")}
            render={<Button className={DELETE_BUTTON_CLASS} size="lg" variant="outline" />}
          >
            {t("Delete…")}
          </AlertDialogTrigger>
        </SettingRow>

        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Delete your account?")}</AlertDialogTitle>
            <AlertDialogDescription className="flex flex-col gap-2" render={<div />}>
              <p>
                {t(
                  "Your goals, plans, progress, memory and uploads are deleted for good. This can’t be undone.",
                )}
              </p>
              {plusNotice}
              {failed && (
                <InputError role="alert">
                  {t("We couldn’t delete your account. Try again or email hello@zoonk.com.")}
                </InputError>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={isPending}
              enter="off"
              onClick={deleteAccount}
              variant="destructive"
            >
              {t("Delete my account")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {asksLogin && (
        <SignInAgainDialog onClose={() => setAsksLogin(false)}>
          {t("For your security, log in again, then delete your account.")}
        </SignInAgainDialog>
      )}
    </>
  );
}
