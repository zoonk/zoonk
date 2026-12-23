"use client";

import {
  BookOpenIcon,
  BriefcaseIcon,
  FileTextIcon,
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
    { href: "/dashboard/courses", icon: BookOpenIcon, label: t("Courses"), tab: true },
    { href: "/dashboard/docs", icon: FileTextIcon, label: t("Documents"), tab: false },
    { href: "/dashboard/people", icon: UsersIcon, label: t("People"), tab: true },
    { href: "/dashboard/jobs", icon: BriefcaseIcon, label: t("Jobs"), tab: false },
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

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Home is every other page's parent, so it's current only on its own address. Changes is one of the
 * settings, though its address isn't.
 */
export function isCurrentPage(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === href;
  }

  return (
    isUnder(pathname, href) ||
    (href === "/dashboard/settings" && isUnder(pathname, "/dashboard/changes"))
  );
}
