"use client";

import { BusyIcon } from "@zoonk/ui/components/button";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TAB_BAR_ITEM_CLASS, TabBarIcon, TabBarTitle } from "./tab-bar";

/** Opens the app's palette from the bar under a phone's page. */
export function TabBarSearch({ onSearch }: { onSearch: () => void }) {
  const t = useExtracted();

  return (
    <button
      aria-haspopup="dialog"
      aria-keyshortcuts={shortcutKeys("search")}
      className={TAB_BAR_ITEM_CLASS}
      onClick={onSearch}
      type="button"
    >
      <TabBarIcon>
        <BusyIcon>
          <SearchIcon aria-hidden="true" className="size-5" />
        </BusyIcon>
      </TabBarIcon>
      <TabBarTitle>
        {t({
          description: "The search item at the end of the phone's tab bar, after the tabs.",
          message: "Search",
        })}
      </TabBarTitle>
    </button>
  );
}
