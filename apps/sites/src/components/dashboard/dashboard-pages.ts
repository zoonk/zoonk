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
  PackageIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

export function useDashboardPages(): FramePlace[] {
  const t = useExtracted();

  return [
    { exact: true, href: "/dashboard", icon: HouseIcon, label: t("Home"), tab: true },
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
    {
      covers: ["/dashboard/lessons"],
      href: "/dashboard/courses",
      icon: BookOpenIcon,
      label: t("Courses"),
      tab: true,
    },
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
    {
      href: "/dashboard/people",
      icon: UsersIcon,
      label: t({
        description: "[site] Everyone who learned on a company's site.",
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
