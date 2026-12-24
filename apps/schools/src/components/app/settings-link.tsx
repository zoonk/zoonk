"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceSideLink } from "@zoonk/learn/shell/place-navigation";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { SettingsIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const HREF = "/settings";

/** Over the account, for whoever may change something there. */
export function SettingsSideLink() {
  const t = useExtracted();
  const place = { href: HREF, icon: SettingsIcon, label: t("Settings"), tab: false };

  return (
    <WithPathname>{(pathname) => <PlaceSideLink pathname={pathname} place={place} />}</WithPathname>
  );
}

/** The same, on a phone, where the account's menu holds what the bar has no room for. */
export function SettingsMenuItem() {
  const t = useExtracted();

  return (
    <DropdownMenuItem render={<LearnLink href={HREF} />}>
      <SettingsIcon aria-hidden="true" />
      {t("Settings")}
    </DropdownMenuItem>
  );
}
