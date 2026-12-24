"use client";

import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { type ComponentProps } from "react";
import { SettingsMenuItem } from "./settings-link";

type Props = Pick<ComponentProps<typeof PlaceSideAccount>, "person"> & {
  at: "bar" | "side";
  hasSettings: boolean;
};

export function AccountMenu({ at, hasSettings, person }: Props) {
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;

  return (
    <Account onLogout={() => void logout()} person={person}>
      {hasSettings && <SettingsMenuItem />}
    </Account>
  );
}
