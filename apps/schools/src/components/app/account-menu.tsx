"use client";

import { type SessionKind } from "@/lib/leave-device";
import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { SmileIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps, useState } from "react";
import { LazyBuddyDialog } from "../buddy/lazy-buddy-dialog";
import { type SchoolBuddy } from "../buddy/school-buddy";
import { TalkMenuItem } from "../safety/talk-menu";
import { HelpMenuItem } from "./help-link";
import { SettingsMenuItem } from "./settings-link";
import { useLeaving } from "./use-leaving";

type Props = {
  at: "bar" | "side";
  /** A student's buddy is there to do lessons with. */
  hasLessons: boolean;
  hasSettings: boolean;
  kind: SessionKind;
  /** `personId` is null for an adult, who is an account and no school's person. */
  person: ComponentProps<typeof PlaceSideAccount>["person"] & {
    buddy: SchoolBuddy | null;
    personId: string | null;
  };
};

export function AccountMenu({ at, hasLessons, hasSettings, kind, person }: Props) {
  const t = useExtracted();
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;
  const [isPicking, setIsPicking] = useState(false);
  const { dialog, leave } = useLeaving({ kind });

  return (
    <>
      <Account onLogout={() => void leave()} person={person}>
        {kind === "student" && (
          <>
            {hasLessons && (
              <DropdownMenuItem onClick={() => setIsPicking(true)}>
                <SmileIcon aria-hidden="true" />
                {t("Your buddy")}
              </DropdownMenuItem>
            )}
            <TalkMenuItem />
          </>
        )}
        {hasSettings && <SettingsMenuItem />}
        {kind === "adult" && <HelpMenuItem />}
      </Account>
      {isPicking && person.personId && (
        <LazyBuddyDialog
          buddy={person.buddy}
          onClose={() => setIsPicking(false)}
          personId={person.personId}
        />
      )}
      {dialog}
    </>
  );
}
