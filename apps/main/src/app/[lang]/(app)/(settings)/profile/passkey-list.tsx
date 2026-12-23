"use client";

import { refreshPasskeysAction } from "@/components/passkeys/refresh-passkeys-action";
import {
  type PasskeyChangeFailure,
  addPasskey,
  deletePasskey,
  renamePasskey,
} from "@zoonk/auth/passkeys/passkey-client";
import { sendEmailCode } from "@zoonk/core/auth/hooks/use-email-code";
import { type PasskeyView } from "@zoonk/core/users/passkeys";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SettingRow } from "@zoonk/learn/_components/setting-rows";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { findRowMenu, useKeepFocus } from "@zoonk/learn/_utils/use-keep-focus";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, currentVisit, untilNavigation } from "@zoonk/utils/page-visit";
import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { SignInAgainDialog } from "../_components/sign-in-again-dialog";
import { DeleteDialog, RenameDialog, usePasskeyName } from "./passkey-dialogs";

const loadFirstPasskeySheet = () => import("@/components/passkeys/first-passkey-sheet");

const FirstPasskeySheet = dynamic(() =>
  loadFirstPasskeySheet().then((mod) => mod.FirstPasskeySheet),
);

type PlainFailure = Exclude<PasskeyChangeFailure, "cancelled" | "codeNeeded" | "signInAgain">;

function useFailureMessage(): (failure: PlainFailure) => string {
  const t = useExtracted();

  const messages: Record<PlainFailure, string> = {
    alreadyAdded: t("This device already has a passkey for your account."),
    failed: t("That didn’t work. Try again in a moment."),
    notConfirmed: t("That wasn’t confirmed with one of your passkeys. Try again."),
  };

  return (failure) => messages[failure];
}

function PasskeyRow({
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

type OpenDialog = { kind: "delete" | "rename"; passkey: PasskeyView };

function findPasskeyList() {
  return document.querySelector("[data-slot=passkey-list]");
}

/** "Add a passkey", which stays when the last passkey goes. */
function findAddPasskey() {
  return findPasskeyList()?.querySelector<HTMLElement>("button[type=submit]");
}

/** `passkeys` comes from the server again after every change, so the list keeps no copy of it. */
export function PasskeyList({
  passkeys,
  person,
}: {
  passkeys: PasskeyView[];
  person: { email: string; image?: string | null; name: string };
}) {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();
  const [asksLogin, setAsksLogin] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [isFirst, setIsFirst] = useState(false);
  const failureMessage = useFailureMessage();
  const keepFocus = useKeepFocus(passkeys, findAddPasskey);

  /** Resolves to whether it changed; a failure has been said by then. */
  const settle = async (run: () => Promise<PasskeyChangeFailure | null>) => {
    const failure = await untilNavigation(
      safeAsync(run).then(async ({ data, error }) => {
        await safeAsync(refreshPasskeysAction);
        return error ? ("failed" as const) : data;
      }),
    );

    if (failure === LEFT) {
      return false;
    }

    if (failure === "signInAgain" || failure === "codeNeeded") {
      setDialog(null);
      setAsksLogin(true);
    } else if (failure && failure !== "cancelled") {
      showErrorToast(failureMessage(failure));
    }

    return failure === null;
  };

  const change = (run: () => Promise<PasskeyChangeFailure | null>) => {
    startTransition(async () => {
      const here = currentVisit();
      await safeAsync(() => settle(run));

      if (here()) {
        setDialog((current) => (current === dialog ? null : current));
      }
    });
  };

  /** The first one needs a code we email, then the sheet takes it from there. */
  const startFirst = async (): Promise<PasskeyChangeFailure | null> => {
    const [sent] = await Promise.all([sendEmailCode(person.email), loadFirstPasskeySheet()]);
    setIsFirst(sent === "sent");
    return sent === "sent" ? "cancelled" : "failed";
  };

  const add = () =>
    change(async () => {
      const added = await addPasskey();

      if (added.status === "codeNeeded") {
        return startFirst();
      }

      return added.status === "added" ? null : added.status;
    });

  const remove = (id: string) => {
    const index = passkeys.findIndex((passkey) => passkey.id === id);
    keepFocus(() => findRowMenu(findPasskeyList(), index));

    change(async () => {
      const deleted = await deletePasskey(id);
      return deleted === "deleted" ? null : deleted;
    });
  };

  /** In the rename sheet's own save, which keeps the name typed if it didn't go through. */
  const rename = (id: string, name: string) =>
    settle(async () => {
      const renamed = await renamePasskey({ id, name });
      return renamed === "renamed" ? null : renamed;
    });

  return (
    <div className="flex flex-col gap-2" data-slot="passkey-list">
      <ListGroup>
        {passkeys.map((passkey) => (
          <PasskeyRow
            key={passkey.id}
            onDelete={() => setDialog({ kind: "delete", passkey })}
            onRename={() => setDialog({ kind: "rename", passkey })}
            passkey={passkey}
          />
        ))}

        <SettingRow
          description={
            passkeys.length > 0
              ? t("You’ll confirm with one of your passkeys first")
              : t("Your fingerprint, face or screen lock on this device")
          }
          label={t("Add a passkey")}
        >
          <form action={add} className="contents">
            <Button
              aria-label={t("Add a passkey")}
              busy={isPending && !dialog}
              icon={<PlusIcon aria-hidden="true" />}
              size="lg"
              type="submit"
              variant="outline"
            >
              {t("Add")}
            </Button>
          </form>
        </SettingRow>
      </ListGroup>

      {asksLogin && (
        <SignInAgainDialog onClose={() => setAsksLogin(false)}>
          {t("For your security, log in again, then add your passkey.")}
        </SignInAgainDialog>
      )}

      {isFirst && <FirstPasskeySheet onClose={() => setIsFirst(false)} person={person} />}

      {dialog?.kind === "rename" && (
        <RenameDialog
          onClose={() => setDialog(null)}
          onSave={(name) => rename(dialog.passkey.id, name)}
          passkey={dialog.passkey}
        />
      )}

      {dialog?.kind === "delete" && (
        <DeleteDialog
          isPending={isPending}
          onClose={() => setDialog(null)}
          onDelete={() => remove(dialog.passkey.id)}
          passkey={dialog.passkey}
        />
      )}
    </div>
  );
}
