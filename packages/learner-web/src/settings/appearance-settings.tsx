"use client";

import {
  type AppearanceActions,
  AppearanceScreen,
  type AppearanceView,
} from "@zoonk/learn/appearance/appearance-screen";
import { Skeleton } from "@zoonk/ui/components/skeleton";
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

/** The room of the page while it loads. A company's site has no buddy to keep room for. */
export function AppearanceRoom({ children }: { children: React.ReactNode }) {
  const { company } = useLearnerSite();
  return company ? <Skeleton className="max-w-column h-27 rounded-lg" /> : children;
}

/** The buddy and home country are changed on zoonk.com, so a company's site leaves them out. */
export function AppearanceSettings({ view }: { view: AppearanceView }) {
  const pathname = usePathname();
  const { company } = useLearnerSite();

  return (
    <AppearanceScreen
      actions={APPEARANCE_ACTIONS}
      languages={company?.languages}
      onLanguageChange={(locale) => void switchLanguage({ href: pathname, locale })}
      view={{ ...view, canPersonalize: view.canPersonalize && !company }}
    />
  );
}
