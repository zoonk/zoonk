"use client";

import { TaskHeaderMenuButton } from "@zoonk/learn/_components/task-header-menu-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { type ComponentType, useState } from "react";

export type ProfileMenuProps = { name: string; path: string; site: string | null };

const menu = createOnDemand(() => import("./profile-menu-open"));

/**
 * What else there is to do with the page: send it to someone, or open it on the company's own site.
 * Few people press it, so the menu's code comes with the press, or as a pointer or the keyboard
 * reaches it.
 */
export function ProfileMenu(props: ProfileMenuProps) {
  const t = useExtracted();
  const [opened, setOpened] = useState<{ Menu: ComponentType<ProfileMenuProps> } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (opened) {
    return <opened.Menu {...props} />;
  }

  const press = async () => {
    setIsLoading(true);
    const loaded = await menu.load();
    setIsLoading(false);

    if (loaded) {
      setOpened({ Menu: loaded.ProfileMenuOpen });
    } else {
      showErrorToast(t("We couldn’t open this menu. Try again."));
    }
  };

  return (
    <TaskHeaderMenuButton
      aria-expanded={false}
      aria-haspopup="menu"
      busy={isLoading}
      onClick={() => void press()}
      onFocus={() => void menu.load()}
      onPointerEnter={() => void menu.load()}
    />
  );
}
