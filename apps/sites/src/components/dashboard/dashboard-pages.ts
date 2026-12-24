"use client";

import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { type FramePlace } from "@zoonk/learn/shell/places";
import {
  BookOpenIcon,
  BriefcaseIcon,
  ExternalLinkIcon,
  HouseIcon,
  LibraryIcon,
  MessageCircleQuestionIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

/** In the order the sidebar lists them. */
export function useDashboardPages(): FramePlace[] {
  const t = useExtracted();

  return [
    { exact: true, href: "/dashboard", icon: HouseIcon, label: t("Home"), tab: true },
    {
      href: "/dashboard/problems",
      icon: MessageCircleQuestionIcon,
      label: t("Problems"),
      tab: true,
    },
    { href: "/dashboard/courses", icon: BookOpenIcon, label: t("Courses"), tab: true },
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
    {
      href: "/dashboard/people",
      icon: UsersIcon,
      label: t({
        description: "[brand-learners] The page of everybody who learns on a brand's page.",
        message: "People",
      }),
      tab: true,
    },
    { href: "/dashboard/jobs", icon: BriefcaseIcon, label: t("Jobs"), tab: false },
  ];
}

export function useSettingsPage(): FramePlace {
  const t = useExtracted();

  return {
    covers: ["/dashboard/changes"],
    href: "/dashboard/settings",
    icon: SettingsIcon,
    label: t("Settings"),
    tab: false,
  };
}

/** The company's page as its visitors see it. */
export function useYourPage() {
  const t = useExtracted();

  return {
    href: ACADEMY_PATH,
    icon: ExternalLinkIcon,
    label: t({ description: "Opens the company's own public page.", message: "Your page" }),
  };
}
