"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { PasskeyEmailCode, PasskeySetup } from "./passkey-setup";

function SheetTitle({ children }: { children: React.ReactNode }) {
  return <DrawerTitle className="text-title">{children}</DrawerTitle>;
}

/**
 * The steps over the settings page, which stays where it was. `onClose` runs once the sheet has
 * closed and given focus back to the button that opened it.
 */
function PasskeySheet({
  children,
  onClose,
}: {
  children: (close: () => void) => React.ReactNode;
  onClose: () => void;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const opener = useRef(document.activeElement);

  return (
    <Drawer
      onOpenChange={setIsOpen}
      onOpenChangeComplete={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={isOpen}
    >
      <DrawerPopup
        finalFocus={() =>
          opener.current instanceof HTMLElement && opener.current.isConnected
            ? opener.current
            : true
        }
      >
        <DrawerContent className="py-6">{children(() => setIsOpen(false))}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

export function PasskeySetupSheet({
  onAdded,
  onClose,
  person,
}: {
  onAdded: () => void;
  onClose: () => void;
  person: React.ComponentProps<typeof PasskeySetup>["person"];
}) {
  const t = useExtracted("passkeys");

  return (
    <PasskeySheet onClose={onClose}>
      {(close) => (
        <PasskeySetup
          onAdded={onAdded}
          onCancel={close}
          person={person}
          title={SheetTitle}
          use={t("Log in with your face, fingerprint or screen lock.")}
        />
      )}
    </PasskeySheet>
  );
}

/** Proves it's them before a change that none of their passkeys confirmed. */
export function PasskeyCodeSheet({
  email,
  onClose,
  onSignedIn,
}: {
  email: string;
  onClose: () => void;
  onSignedIn: () => void;
}) {
  return (
    <PasskeySheet onClose={onClose}>
      {(close) => (
        <PasskeyEmailCode
          email={email}
          onCancel={close}
          onSignedIn={onSignedIn}
          title={SheetTitle}
        />
      )}
    </PasskeySheet>
  );
}
