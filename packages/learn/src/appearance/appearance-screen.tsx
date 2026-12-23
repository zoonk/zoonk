"use client";

import { type ResolvedBuddy } from "@zoonk/core/profile/default-buddy";
import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { ListGroup } from "../_components/list-group";
import { SwitchSettingRow } from "../_components/setting-rows";
import { LIST_DETAIL_GRID_CLASS } from "../_components/side-detail";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { type BuddyLook } from "../buddies/buddy-picker";
import { type CountryName, type SuggestedCountry } from "../country/country-choice";
import { type AppearanceBuddy, BuddySettings } from "./buddy-settings";
import { HomeCountrySetting } from "./home-country-setting";
import { LanguageSetting } from "./language-setting";

export type { AppearanceBuddy } from "./buddy-settings";

export type AppearanceView = {
  availableGlasses: BuddyGlasses[];
  /** Whether their buddy and home country change here, which are only ever zoonk.com's. */
  canPersonalize: boolean;
  look: BuddyLook;
  buddy: ResolvedBuddy;
  /** Where the learner lives: where they signed in from until they change it; null when that wasn't known. */
  homeCountry: CountryName | null;
  homeCountrySuggested: readonly SuggestedCountry[];
  /** Null for a visitor, who has nowhere to keep it. */
  soundsEnabled: boolean | null;
};

/** How Preferences saves. Each resolves to whether it was saved. */
export type AppearanceActions = {
  saveBuddy: (buddy: AppearanceBuddy) => Promise<boolean>;
  setHomeCountry: (country: string) => Promise<boolean>;
  setSoundsEnabled: (enabled: boolean) => Promise<boolean>;
};

function useAppearance({ actions, view }: { actions: AppearanceActions; view: AppearanceView }) {
  const [buddy, setOptimisticBuddy] = useOptimistic(view.buddy);
  const [soundsEnabled, setOptimisticSounds] = useOptimistic(view.soundsEnabled);
  const [homeCountry, setOptimisticHome] = useOptimistic(view.homeCountry);

  const { run } = useOptimisticSave();

  return {
    buddy,
    homeCountry,
    saveBuddy: (next: AppearanceBuddy, onSaved?: () => void) =>
      run(
        () => setOptimisticBuddy({ ...next, picked: true }),
        () => actions.saveBuddy(next),
        onSaved,
      ),
    setHomeCountry: (next: CountryName) =>
      run(
        () => setOptimisticHome(next),
        () => actions.setHomeCountry(next.code),
      ),
    setSoundsEnabled: (next: boolean) =>
      run(
        () => setOptimisticSounds(next),
        () => actions.setSoundsEnabled(next),
      ),
    soundsEnabled,
  };
}

export function AppearanceScreen({
  actions,
  languages,
  onLanguageChange,
  view,
}: {
  actions: AppearanceActions;
  languages?: readonly SupportedLocale[];
  onLanguageChange: (locale: SupportedLocale) => void;
  view: AppearanceView;
}) {
  const t = useExtracted();
  const appearance = useAppearance({ actions, view });

  return (
    <div
      className={cn(
        "flex flex-col gap-7 @max-[40rem]/preferences:flex!",
        view.canPersonalize ? LIST_DETAIL_GRID_CLASS : "max-w-column",
      )}
      data-slot="appearance-screen"
    >
      {view.canPersonalize && (
        <BuddySettings
          availableGlasses={view.availableGlasses}
          look={view.look}
          onSave={appearance.saveBuddy}
          buddy={appearance.buddy}
        />
      )}

      <ListGroup className="xl:in-data-signed-in:col-start-1 xl:in-data-signed-in:row-start-1">
        {appearance.soundsEnabled !== null && (
          <SwitchSettingRow
            checked={appearance.soundsEnabled}
            label={t("Sounds")}
            leading={<Volume2Icon aria-hidden="true" />}
            onCheckedChange={appearance.setSoundsEnabled}
          />
        )}
        <LanguageSetting languages={languages} onChange={onLanguageChange} />
        {view.canPersonalize && (
          <HomeCountrySetting
            onChange={appearance.setHomeCountry}
            suggested={view.homeCountrySuggested}
            value={appearance.homeCountry}
          />
        )}
      </ListGroup>
    </div>
  );
}
