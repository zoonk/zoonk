"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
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
import { LogOutIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useLeaving } from "./use-leaving";

/** For whoever lost a phone with a class on it, and whoever is done with the account, which is deleted on zoonk.com. */
export function HelpAccountMenu({ accountUrl }: { accountUrl: string }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const { dialog, leave } = useLeaving({ isEverywhere: true, kind: "adult" });

  return (
    <>
      <TaskHeaderMenu label={t("Account options")}>
        <DropdownMenuItem onClick={() => setOpen(true)}>
          <LogOutIcon />
          {t("Log out everywhere")}
        </DropdownMenuItem>
        <DropdownMenuItem
          render={<a href={accountUrl} rel="noopener noreferrer" target="_blank" />}
        >
          <Trash2Icon />
          {t("Delete account")}
        </DropdownMenuItem>
      </TaskHeaderMenu>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Log out everywhere?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("On every phone and computer, this one too.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void leave()}>{t("Log out")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {dialog}
    </>
  );
}
