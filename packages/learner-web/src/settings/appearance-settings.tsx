"use client";

import {
  type AppearanceActions,
  AppearanceScreen,
  type AppearanceView,
} from "@zoonk/learn/appearance/appearance-screen";
import { useLearnerSite } from "../components/learn/learner-site";
import { usePathname } from "../i18n/navigation";
import { switchLanguage } from "../i18n/switch-language";
import {
  saveBuddyAction,
  setHomeCountryAction,
  setSoundsEnabledAction,
} from "./appearance-actions";

const APPEARANCE_ACTIONS: AppearanceActions = {
  saveBuddy: saveBuddyAction,
  setHomeCountry: setHomeCountryAction,
  setSoundsEnabled: setSoundsEnabledAction,
};

export function AppearanceSettings({ view }: { view: AppearanceView }) {
  const pathname = usePathname();
  const { company } = useLearnerSite();

  return (
    <AppearanceScreen
      actions={APPEARANCE_ACTIONS}
      languages={company?.languages}
      onLanguageChange={(locale) => void switchLanguage({ href: pathname, locale })}
      view={view}
    />
  );
}
