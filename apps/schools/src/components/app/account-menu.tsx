"use client";

import { leaveSchool } from "@/lib/leave-device";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { logout } from "@zoonk/learner-web/lib/logout";
import { safeAsync } from "@zoonk/utils/error";
import { type ComponentProps } from "react";
import { SettingsMenuItem } from "./settings-link";

type Props = Pick<ComponentProps<typeof PlaceSideAccount>, "person"> & {
  at: "bar" | "side";
  hasSettings: boolean;
  /** A child's and a family's session is this app's own, and an adult's is Zoonk's. */
  kind: "adult" | "family" | "student";
};

export function AccountMenu({ at, hasSettings, kind, person }: Props) {
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;

  async function leave() {
    const { error } = await safeAsync(() =>
      kind === "adult"
        ? logout()
        : leaveSchool(getPathname({ href: kind === "student" ? "/student" : "/", locale })),
    );

    if (error) {
      onFailed();
    }
  }

  return (
    <Account onLogout={() => void leave()} person={person}>
      {hasSettings && <SettingsMenuItem />}
    </Account>
  );
}
