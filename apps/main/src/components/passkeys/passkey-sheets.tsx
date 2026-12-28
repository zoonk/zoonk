"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { PasskeyEmailCode, PasskeySetup } from "./passkey-setup";

function SheetTitle({ children }: { children: React.ReactNode }) {
  return <DrawerTitle className="text-title">{children}</DrawerTitle>;
}

/** The steps over the settings page, which stays where it was. */
function PasskeySheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <DrawerPopup>
        <DrawerContent className="py-6">{children}</DrawerContent>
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
      <PasskeySetup
        onAdded={onAdded}
        onCancel={onClose}
        person={person}
        title={SheetTitle}
        use={t("Log in with your face, fingerprint or screen lock.")}
      />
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
      <PasskeyEmailCode
        email={email}
        onCancel={onClose}
        onSignedIn={onSignedIn}
        title={SheetTitle}
      />
    </PasskeySheet>
  );
}
