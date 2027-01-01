"use client";

import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { PasskeyEmailCode, PasskeySetup, type PasskeyStepParts } from "./passkey-setup";

function SheetTitle({ children }: { children: React.ReactNode }) {
  return <DrawerTitle className="text-title">{children}</DrawerTitle>;
}

function SheetContent({ children }: { children: React.ReactNode }) {
  return <DrawerContent className="flex flex-col gap-6 pt-6">{children}</DrawerContent>;
}

const SHEET_PARTS: PasskeyStepParts = {
  Actions: DrawerFooter,
  Content: SheetContent,
  Title: SheetTitle,
};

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
        {children(() => setIsOpen(false))}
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
          parts={SHEET_PARTS}
          person={person}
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
          parts={SHEET_PARTS}
        />
      )}
    </PasskeySheet>
  );
}
