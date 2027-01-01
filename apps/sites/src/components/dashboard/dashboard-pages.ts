"use client";

import {
  BookOpenIcon,
  BriefcaseIcon,
  HouseIcon,
  LibraryIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  PackageIcon,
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

export function useDashboardPages(): DashboardPage[] {
  const t = useExtracted();

  return [
    { href: "/dashboard", icon: HouseIcon, label: t("Home"), tab: true },
    {
      href: "/dashboard/problems",
      icon: MessageCircleQuestionIcon,
      label: t({
        description:
          "[asked-questions] What people sent a company from its page, as a page of its dashboard.",
        id: "askedQuestions",
        message: "Questions",
      }),
      tab: true,
    },
    { href: "/dashboard/lessons", icon: BookOpenIcon, label: t("Lessons"), tab: true },
    { href: "/dashboard/products", icon: PackageIcon, label: t("Products"), tab: false },
    {
      href: "/dashboard/sources",
      icon: LibraryIcon,
      label: t({
        description:
          "[company-sources] The websites, files and folders a company's page and lessons are made from.",
        id: "companySources",
        message: "Sources",
      }),
      tab: false,
    },
    { href: "/dashboard/people", icon: UsersIcon, label: t("People"), tab: true },
    { href: "/dashboard/jobs", icon: BriefcaseIcon, label: t("Jobs"), tab: false },
  ];
}

export function useSettingsPage(): DashboardPage {
  const t = useExtracted();
  return { href: "/dashboard/settings", icon: SettingsIcon, label: t("Settings"), tab: false };
}

export function useYourPageLabel(): string {
  const t = useExtracted();
  return t({ description: "Opens the company's own public page.", message: "Your page" });
}

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Home is every other page's parent, so it's current only on its own address. Changes is one of the
 * settings, and a course is among the lessons, though their addresses aren't.
 */
export function isCurrentPage(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === href;
  }

  return (
    isUnder(pathname, href) ||
    (href === "/dashboard/lessons" && isUnder(pathname, "/dashboard/courses")) ||
    (href === "/dashboard/settings" && isUnder(pathname, "/dashboard/changes"))
  );
}
