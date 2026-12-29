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
import { RevealWhenShown } from "@zoonk/learn/_components/reveal-when-shown";
import { findRowMenu, useKeepFocus } from "@zoonk/learn/_utils/use-keep-focus";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, currentVisit, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { Suspense, useState, useTransition } from "react";
import { DeleteDialog, RenameDialog } from "./passkey-dialogs";
import { AddPasskeyRow, PasskeyRow, UnconfirmedChange } from "./passkey-rows";

const loadSheets = () => import("@/components/passkeys/passkey-sheets");
const PasskeySetupSheet = dynamic(() => loadSheets().then((mod) => mod.PasskeySetupSheet));
const PasskeyCodeSheet = dynamic(() => loadSheets().then((mod) => mod.PasskeyCodeSheet));

type Failure = PasskeyChangeFailure | "codeNotSent";
type PlainFailure = Exclude<Failure, "cancelled" | "codeNeeded" | "codeWorks">;

type Person = { email: string; image?: string | null; name: string };

/** Adding a passkey, or deleting the one with this id. */
type Change = { action: "add" } | { action: "delete"; id: string };

function useFailureMessage(): (failure: PlainFailure) => string {
  const t = useExtracted();

  const messages: Record<PlainFailure, string> = {
    alreadyAdded: t("This device already has a passkey for your account."),
    codeNotSent: t("We couldn’t send a code. Try again."),
    failed: t("That didn’t work. Try again in a moment."),
    notConfirmed: t("That wasn’t confirmed with one of your passkeys. Try again."),
    outdated: t("Update this browser to add a passkey."),
  };

  return (failure) => messages[failure];
}

function runChange(change: Change): Promise<PasskeyChangeFailure | "added" | "deleted"> {
  return change.action === "add" ? addPasskey() : deletePasskey(change.id);
}

type OpenDialog = { kind: "delete" | "rename"; passkey: PasskeyView };

function findPasskeyList() {
  return document.querySelector("[data-slot=passkey-list]");
}

/** "Add a passkey", which stays when the last passkey goes. */
function findAddPasskey() {
  return findPasskeyList()?.querySelector<HTMLElement>("button[type=submit]");
}

/** The sheet takes the change from the code on. */
function ChangeCodeSheet({
  change,
  onAdded,
  onClose,
  onConfirmed,
  person,
}: {
  change: Change;
  onAdded: () => void;
  onClose: () => void;
  onConfirmed: (id: string) => void;
  person: Person;
}) {
  return (
    // Its code loads as it opens, which would hide the page around it, focus and all.
    <Suspense>
      {change.action === "add" ? (
        <PasskeySetupSheet onAdded={onAdded} onClose={onClose} person={person} />
      ) : (
        <PasskeyCodeSheet
          email={person.email}
          onClose={onClose}
          onSignedIn={() => onConfirmed(change.id)}
        />
      )}
    </Suspense>
  );
}

/** `passkeys` comes from the server again after every change, so the list keeps no copy of it. */
export function PasskeyList({
  footer,
  passkeys,
  person,
}: {
  footer: React.ReactNode;
  passkeys: PasskeyView[];
  person: Person;
}) {
  const [isPending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [running, setRunning] = useState<Change | null>(null);
  /** What none of their passkeys confirmed, and a code still can. */
  const [unconfirmed, setUnconfirmed] = useState<Change | null>(null);
  /** A toast would cover the button that asks for another. */
  const [isCodeUnsent, setIsCodeUnsent] = useState(false);
  const [waitsForCode, setWaitsForCode] = useState<Change | null>(null);
  const failureMessage = useFailureMessage();
  const keepFocus = useKeepFocus(passkeys, findAddPasskey);

  /** Resolves to whether it changed; a failure has been said by then. */
  const settle = async (run: () => Promise<Failure | null>, change?: Change) => {
    const failure = await untilNavigation(
      safeAsync(run).then(async ({ data, error }) => {
        await safeAsync(refreshPasskeysAction);
        return error ? ("failed" as const) : data;
      }),
    );

    if (failure === LEFT) {
      return false;
    }

    if (failure === "codeWorks" && change) {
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

  const start = (change: Change, run: () => Promise<Failure | null>) => {
    setRunning(change);

    startTransition(async () => {
      const here = currentVisit();
      await safeAsync(() => settle(run, change));

      if (here()) {
        setDialog((current) => (current === dialog ? null : current));
      }
    });
  };

  const emailCode = async (change: Change): Promise<Failure | null> => {
    const [sent] = await Promise.all([sendEmailCode(person.email), loadSheets()]);

    if (sent !== "sent") {
      return "codeNotSent";
    }

    setWaitsForCode(change);
    return "cancelled";
  };

  const emailUnconfirmed = (change: Change) => {
    setIsCodeUnsent(false);

    start(change, async () => {
      setIsCodeUnsent((await emailCode(change)) === "codeNotSent");
      return "cancelled";
    });
  };

  const make = (change: Change) => {
    setUnconfirmed(null);
    setIsCodeUnsent(false);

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
    <div className="flex flex-col gap-3" data-slot="passkey-list">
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
          isAdding={isPending && !unconfirmed && running?.action === "add"}
          needsPasskey={passkeys.length > 0 && !unconfirmed}
          onAdd={() => make({ action: "add" })}
        />
      </ListGroup>

      <div className="flex flex-col gap-3">
        {unconfirmed && (
          <>
            <RevealWhenShown />
            <UnconfirmedChange
              isCodeUnsent={isCodeUnsent}
              isPending={isPending}
              onEmail={() => emailUnconfirmed(unconfirmed)}
            />
          </>
        )}

        {footer}
      </div>

      {waitsForCode && (
        <ChangeCodeSheet
          change={waitsForCode}
          onAdded={() => {
            keepFocus(findAddPasskey);
            setUnconfirmed(null);
            setWaitsForCode(null);
          }}
          onClose={() => setWaitsForCode(null)}
          onConfirmed={(id) => {
            setWaitsForCode(null);
            remove(id);
          }}
          person={person}
        />
      )}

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
