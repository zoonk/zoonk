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
  /** False for a child or a family's phone, whose session is this app's own. */
  hasAccount: boolean;
  hasSettings: boolean;
};

export function AccountMenu({ at, hasAccount, hasSettings, person }: Props) {
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;

  async function leave() {
    const { error } = await safeAsync(() =>
      hasAccount ? logout() : leaveSchool(getPathname({ href: "/student", locale })),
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
