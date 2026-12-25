"use client";

import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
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
import { RowOutside } from "@zoonk/ui/components/row-chevron";
import { LogOutIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLeaving } from "./use-leaving";

function RowWords({ children, icon }: { children: React.ReactNode; icon: React.ReactNode }) {
  return (
    <>
      <ListRowLeading>
        <ListRowIcon>{icon}</ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{children}</ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </>
  );
}

/** For whoever lost a phone with a class on it, and whoever is done with the account, which is deleted on zoonk.com. */
export function AccountRows({ accountUrl }: { accountUrl: string }) {
  const t = useExtracted();
  const { dialog, leave } = useLeaving({ isEverywhere: true, kind: "adult" });

  return (
    <>
      <ListGroup>
        <AlertDialog>
          <AlertDialogTrigger render={<ListRowButton chevron={false} />}>
            <RowWords icon={<LogOutIcon />}>{t("Log out everywhere")}</RowWords>
          </AlertDialogTrigger>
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
        <a
          className={LIST_ROW_INTERACTIVE_CLASS}
          href={accountUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          <RowWords icon={<Trash2Icon />}>{t("Delete account")}</RowWords>
          <RowOutside />
        </a>
      </ListGroup>
      {dialog}
    </>
  );
}
