"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useSave } from "@zoonk/learn/_components/use-save";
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
import { useRouter } from "../i18n/navigation";
import { blockPersonAction } from "./block-person-action";

export function BlockDialog({
  name,
  onClose,
  username,
}: {
  name: string;
  onClose: () => void;
  username: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const { isPending, save } = useSave();

  const block = () =>
    save(
      async () => {
        const isBlocked = await blockPersonAction(username);

        if (!isBlocked) {
          saveFailed();
        }

        return isBlocked;
      },
      () => router.replace("/today"),
    );

  return (
    <AlertDialog onOpenChange={(open) => !open && !isPending && onClose()} open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t({
              description: "Asked before somebody blocks {name}.",
              message: "Block {name}?",
              values: { name },
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t({
              description: "What blocking somebody does. They aren't told.",
              message: "You won’t see each other on Zoonk. We don’t tell them.",
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={isPending} enter="off" onClick={block}>
            {t({
              description: "Keeps the reader and somebody else from seeing each other.",
              message: "Block",
            })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
