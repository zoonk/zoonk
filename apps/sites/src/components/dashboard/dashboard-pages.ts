"use client";

import {
  HouseIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

export type DashboardPage = {
  href: string;
  icon: LucideIcon;
  label: string;
  /** A phone's tab bar holds it; the others are behind More. */
  tab: boolean;
};

/** In the order the sidebar lists them. */
export function useDashboardPages(): DashboardPage[] {
  const t = useExtracted();

  return [
    { href: "/dashboard", icon: HouseIcon, label: t("Home"), tab: true },
    {
      href: "/dashboard/problems",
      icon: MessageCircleQuestionIcon,
      label: t("Problems"),
      tab: true,
    },
    { href: "/dashboard/people", icon: UsersIcon, label: t("People"), tab: true },
  ];
}

export function useSettingsPage(): DashboardPage {
  const t = useExtracted();
  return { href: "/dashboard/settings", icon: SettingsIcon, label: t("Settings"), tab: false };
}

/** The company's page as its visitors see it. */
export function useYourPageLabel(): string {
  const t = useExtracted();
  return t({ description: "Opens the company's own public page.", message: "Your page" });
}

/** Home is every other page's parent, so it's current only on its own address. */
export function isCurrentPage(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
}
