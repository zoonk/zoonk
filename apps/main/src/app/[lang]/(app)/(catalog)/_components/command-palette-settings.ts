"use client";

import { getMenu } from "@zoonk/learner-web/lib/menu";
import { useExtracted } from "next-intl";
import { createNavigationPaletteItem } from "./command-palette-items";

export function useSettingsPaletteItems(isLoggedIn: boolean) {
  const t = useExtracted();
  const keywords = t("Settings");

  return [
    createNavigationPaletteItem({
      id: "settings",
      label: t("Settings"),
      menu: getMenu("settings"),
    }),
    ...(isLoggedIn
      ? [
          createNavigationPaletteItem({
            id: "ownPage",
            label: t({
              description: "Somebody's own page about themselves.",
              message: "Your page",
            }),
            menu: getMenu("page"),
          }),
          createNavigationPaletteItem({
            id: "profile",
            keywords,
            label: t("Profile"),
            menu: getMenu("profile"),
          }),
          createNavigationPaletteItem({
            id: "aboutYou",
            keywords: `${keywords} ${t("Memory")} ${t("How you learn")}`,
            label: t("About you"),
            menu: getMenu("aboutYou"),
          }),
          createNavigationPaletteItem({
            id: "subscription",
            keywords,
            label: t("Subscription"),
            menu: getMenu("subscription"),
          }),
        ]
      : []),
    createNavigationPaletteItem({
      id: "appearance",
      keywords: `${keywords} ${t("Appearance")}`,
      label: t({
        description:
          "[app-settings] The Preferences page for configuring the buddy, sounds, and app language.",
        message: "Preferences",
      }),
      menu: getMenu("appearance"),
    }),
    createNavigationPaletteItem({
      id: "reminders",
      keywords,
      label: t("Reminders"),
      menu: getMenu("reminders"),
    }),
    createNavigationPaletteItem({
      id: "language",
      keywords,
      label: t({
        description: "[language-label] Label for choosing the app language.",
        message: "Language",
      }),
      menu: getMenu("appearance"),
    }),
    createNavigationPaletteItem({
      id: "download",
      keywords: "iPhone iPad iOS Android",
      label: t("Get the app"),
      menu: getMenu("download"),
    }),
  ];
}
