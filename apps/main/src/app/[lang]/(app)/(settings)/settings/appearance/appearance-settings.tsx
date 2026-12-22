"use client";

import {
  type AppearanceActions,
  AppearanceScreen,
  type AppearanceView,
} from "@zoonk/learn/appearance/appearance-screen";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { switchLanguage } from "@zoonk/learner-web/i18n/switch-language";
import {
  saveBuddyAction,
  setHomeCountryAction,
  setSoundsEnabledAction,
} from "@zoonk/learner-web/settings/appearance-actions";

const APPEARANCE_ACTIONS: AppearanceActions = {
  saveBuddy: saveBuddyAction,
  setHomeCountry: setHomeCountryAction,
  setSoundsEnabled: setSoundsEnabledAction,
};

export function AppearanceSettings({ view }: { view: AppearanceView }) {
  const pathname = usePathname();

  return (
    <AppearanceScreen
      actions={APPEARANCE_ACTIONS}
      onLanguageChange={(locale) => void switchLanguage({ href: pathname, locale })}
      view={view}
    />
  );
}
