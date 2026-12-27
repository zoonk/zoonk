"use client";

import { canChangeRules, canKeepClasses, canTakeRecords } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  BookOpenIcon,
  CalendarDaysIcon,
  ClockIcon,
  DatabaseIcon,
  EyeIcon,
  HeartHandshakeIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageCircleIcon,
  NotebookPenIcon,
  SchoolIcon,
  SparklesIcon,
  ToggleRightIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

type SettingsRow = { href: `/settings/${string}`; icon: LucideIcon; label: string };

/** Each page of the settings this person may open, for the settings and for the search box. */
export function useSettingsPages({
  areas,
  hasTools,
  schoolName,
}: {
  areas: SchoolAreas;
  /** Whether the school has parts of the app to turn off. */
  hasTools: boolean;
  schoolName: string;
}): SettingsRow[] {
  const t = useExtracted();
  const isTheirs = canChangeRules(areas);

  return [
    isTheirs && { href: "/settings/school", icon: SchoolIcon, label: schoolName },
    isTheirs && {
      href: "/settings/grading",
      icon: BookOpenIcon,
      label: t({
        description: "A school's settings: the official curriculum it follows and how it marks.",
        message: "Curriculum and grading",
      }),
    },
    canKeepClasses(areas) && {
      href: "/settings/year",
      icon: CalendarDaysIcon,
      label: t({ description: "The months a school teaches in.", message: "School year" }),
    },
    hasTools && {
      href: "/settings/tools",
      icon: ToggleRightIcon,
      label: t({
        description: "A school's settings: which parts of the app it uses.",
        message: "What your school uses",
      }),
    },
    isTheirs && { href: "/settings/students", icon: KeyRoundIcon, label: t("How students log in") },
    isTheirs && {
      href: "/settings/talk",
      icon: HeartHandshakeIcon,
      label: t("Who students can ask for"),
    },
    isTheirs &&
      areas.messages && {
        href: "/settings/messages",
        icon: MessageCircleIcon,
        label: t("Messages to families"),
      },
    isTheirs && {
      href: "/settings/notes",
      icon: NotebookPenIcon,
      label: t({
        description:
          "A school's settings: the few choices of a note a teacher writes with one tap.",
        message: "Quick notes",
      }),
    },
    isTheirs && { href: "/settings/ai", icon: SparklesIcon, label: t("Artificial intelligence") },
    areas.roles && { href: "/settings/roles", icon: EyeIcon, label: t("Who sees what") },
    canTakeRecords(areas) && {
      href: "/settings/data",
      icon: DatabaseIcon,
      label: t("Students’ data"),
    },
    areas.history && {
      href: "/settings/history",
      icon: ClockIcon,
      label: t({ description: "Who saw or changed what in a school.", message: "Who did what" }),
    },
  ].filter((row): row is SettingsRow => Boolean(row));
}
