"use client";

import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { type ComponentProps } from "react";

type Props = Pick<ComponentProps<typeof PlaceSideAccount>, "person"> & { at: "bar" | "side" };

export function AccountMenu({ at, person }: Props) {
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;
  return <Account onLogout={() => void logout()} person={person} />;
}
