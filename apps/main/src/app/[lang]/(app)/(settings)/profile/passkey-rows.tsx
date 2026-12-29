"use client";

import { type PasskeyView } from "@zoonk/core/users/passkeys";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SettingRow } from "@zoonk/learn/_components/setting-rows";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePasskeyName } from "./passkey-dialogs";

export function PasskeyRow({
  onDelete,
  onRename,
  passkey,
}: {
  onDelete: () => void;
  onRename: () => void;
  passkey: PasskeyView;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const name = usePasskeyName(passkey);

  return (
    <ListRow className="items-center gap-x-4">
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {passkey.createdAt && (
          <ListRowDescription>
            {t("Added {date}", { date: formatDate(passkey.createdAt, "row", { year: "always" }) })}
          </ListRowDescription>
        )}
      </ListRowContent>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t("Options for “{name}”", { name })}
              className="text-muted-foreground shrink-0"
              edge="end"
              size="icon"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem aria-haspopup="dialog" onClick={onRename}>
            <PencilIcon aria-hidden="true" />
            {t("Rename")}
          </DropdownMenuItem>
          <DropdownMenuItem aria-haspopup="dialog" onClick={onDelete} variant="destructive">
            <Trash2Icon aria-hidden="true" />
            {t("Delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ListRow>
  );
}

export function AddPasskeyRow({
  isAdding,
  needsPasskey,
  onAdd,
}: {
  isAdding: boolean;
  needsPasskey: boolean;
  onAdd: () => void;
}) {
  const t = useExtracted();

  return (
    <SettingRow
      description={needsPasskey && t("You’ll confirm with one of your passkeys first")}
      label={t("Add a passkey")}
    >
      <form action={onAdd} className="contents">
        <Button
          aria-label={t("Add a passkey")}
          busy={isAdding}
          icon={<PlusIcon aria-hidden="true" />}
          size="lg"
          type="submit"
          variant="outline"
        >
          {t("Add")}
        </Button>
      </form>
    </SettingRow>
  );
}

/** Stays until it's settled, so someone who lost the phone with their passkey has time to reach it. */
export function UnconfirmedChange({
  isCodeUnsent,
  isPending,
  onEmail,
}: {
  isCodeUnsent: boolean;
  isPending: boolean;
  onEmail: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-destructive-text text-sm" role="alert">
        {isCodeUnsent
          ? t("We couldn’t send a code. Try again.")
          : t("That wasn’t confirmed with one of your passkeys.")}
      </p>
      <Button busy={isPending} onClick={onEmail} size="lg" type="button" variant="outline">
        {t("Email me a code")}
      </Button>
    </div>
  );
}
