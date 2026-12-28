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
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { findRowMenu, useKeepFocus } from "@zoonk/learn/_utils/use-keep-focus";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, currentVisit, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { Suspense, useState, useTransition } from "react";
import { SignInAgainDialog } from "../_components/sign-in-again-dialog";
import { DeleteDialog, RenameDialog } from "./passkey-dialogs";
import { AddPasskeyRow, PasskeyRow, UnconfirmedChange } from "./passkey-rows";

const loadSheets = () => import("@/components/passkeys/passkey-sheets");
const PasskeySetupSheet = dynamic(() => loadSheets().then((mod) => mod.PasskeySetupSheet));
const PasskeyCodeSheet = dynamic(() => loadSheets().then((mod) => mod.PasskeyCodeSheet));

type PlainFailure = Exclude<
  PasskeyChangeFailure,
  "cancelled" | "codeNeeded" | "codeWorks" | "signInAgain"
>;

/** Adding a passkey, or deleting the one with this id. */
type Change = { action: "add" } | { action: "delete"; id: string };

function useFailureMessage(): (failure: PlainFailure) => string {
  const t = useExtracted();

  const messages: Record<PlainFailure, string> = {
    alreadyAdded: t("This device already has a passkey for your account."),
    failed: t("That didn’t work. Try again in a moment."),
    notConfirmed: t("That wasn’t confirmed with one of your passkeys. Try again."),
  };

  return (failure) => messages[failure];
}

function runChange(change: Change): Promise<PasskeyChangeFailure | "added" | "deleted"> {
  return change.action === "add"
    ? addPasskey().then(({ status }) => status)
    : deletePasskey(change.id);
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
  const [running, setRunning] = useState<Change | null>(null);
  /** What none of their passkeys confirmed, and a code still can. */
  const [unconfirmed, setUnconfirmed] = useState<Change | null>(null);
  const [waitsForCode, setWaitsForCode] = useState<Change | null>(null);
  const failureMessage = useFailureMessage();
  const keepFocus = useKeepFocus(passkeys, findAddPasskey);

  /** Resolves to whether it changed; a failure has been said by then. */
  const settle = async (run: () => Promise<PasskeyChangeFailure | null>, change?: Change) => {
    const failure = await untilNavigation(
      safeAsync(run).then(async ({ data, error }) => {
        await safeAsync(refreshPasskeysAction);
        return error ? ("failed" as const) : data;
      }),
    );

    if (failure === LEFT) {
      return false;
    }

    if (failure === "signInAgain") {
      setDialog(null);
      setAsksLogin(true);
    } else if (failure === "codeWorks" && change) {
      setUnconfirmed(change);
    } else if (
      failure &&
      failure !== "cancelled" &&
      failure !== "codeNeeded" &&
      failure !== "codeWorks"
    ) {
      showErrorToast(failureMessage(failure));
    }

    return failure === null;
  };

  const start = (change: Change, run: () => Promise<PasskeyChangeFailure | null>) => {
    setRunning(change);

    startTransition(async () => {
      const here = currentVisit();
      await safeAsync(() => settle(run, change));

      if (here()) {
        setDialog((current) => (current === dialog ? null : current));
      }
    });
  };

  /** The sheet takes it from the code. */
  const emailCode = async (change: Change): Promise<PasskeyChangeFailure | null> => {
    const [sent] = await Promise.all([sendEmailCode(person.email), loadSheets()]);

    if (sent !== "sent") {
      return "failed";
    }

    setWaitsForCode(change);
    return "cancelled";
  };

  const make = (change: Change) => {
    setUnconfirmed(null);

    start(change, async () => {
      const result = await runChange(change);

      if (result === "codeNeeded") {
        return emailCode(change);
      }

      return result === "added" || result === "deleted" ? null : result;
    });
  };

  const remove = (id: string) => {
    const index = passkeys.findIndex((passkey) => passkey.id === id);
    keepFocus(() => findRowMenu(findPasskeyList(), index));
    make({ action: "delete", id });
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

        <AddPasskeyRow
          hasPasskeys={passkeys.length > 0}
          isAdding={isPending && !unconfirmed && running?.action === "add"}
          onAdd={() => make({ action: "add" })}
        />
      </ListGroup>

      {unconfirmed && (
        <UnconfirmedChange
          isPending={isPending}
          onEmail={() => start(unconfirmed, () => emailCode(unconfirmed))}
        />
      )}

      {asksLogin && (
        <SignInAgainDialog onClose={() => setAsksLogin(false)}>
          {t("For your security, log in again, then add your passkey.")}
        </SignInAgainDialog>
      )}

      {/* Its code loads as it opens, which would hide the page around it, focus and all. */}
      <Suspense>
        {waitsForCode?.action === "add" && (
          <PasskeySetupSheet
            onAdded={() => {
              keepFocus(findAddPasskey);
              setUnconfirmed(null);
              setWaitsForCode(null);
            }}
            onClose={() => setWaitsForCode(null)}
            person={person}
          />
        )}

        {waitsForCode?.action === "delete" && (
          <PasskeyCodeSheet
            email={person.email}
            onClose={() => setWaitsForCode(null)}
            onSignedIn={() => {
              setWaitsForCode(null);
              remove(waitsForCode.id);
            }}
          />
        )}
      </Suspense>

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
