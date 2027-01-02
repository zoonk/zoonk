"use client";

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
import { type Setting, groupSettings } from "./group-settings";

type SettingsPage = { icon: LucideIcon; label: string };

/** What each setting's row and its line in the search box say. The plan's own row says which one it is. */
export function useSettingWords(
  schoolName: string,
): Record<Exclude<Setting, "contract">, SettingsPage> {
  const t = useExtracted();

  return {
    ai: { icon: SparklesIcon, label: t("Artificial intelligence") },
    data: { icon: DatabaseIcon, label: t("Students’ data") },
    grading: {
      icon: BookOpenIcon,
      label: t({
        description: "A school's settings: the official curriculum it follows and how it marks.",
        message: "Curriculum and grading",
      }),
    },
    history: {
      icon: ClockIcon,
      label: t({ description: "Who saw or changed what in a school.", message: "Who did what" }),
    },
    messages: { icon: MessageCircleIcon, label: t("Messages to families") },
    notes: {
      icon: NotebookPenIcon,
      label: t({
        description:
          "A school's settings: the few choices of a note a teacher writes with one tap.",
        message: "Quick notes",
      }),
    },
    roles: { icon: EyeIcon, label: t("Who sees what") },
    school: { icon: SchoolIcon, label: schoolName },
    students: { icon: KeyRoundIcon, label: t("How students log in") },
    talk: { icon: HeartHandshakeIcon, label: t("Who students can ask for") },
    tools: {
      icon: ToggleRightIcon,
      label: t({
        description: "A school's settings: which parts of the app it uses.",
        message: "What your school uses",
      }),
    },
    year: {
      icon: CalendarDaysIcon,
      label: t({ description: "The months a school teaches in.", message: "School year" }),
    },
  };
}

/** Each page of the settings this person may open, for the search box, which finds the plan by itself. */
export function useSettingsPages({
  areas,
  schoolName,
}: {
  areas: SchoolAreas;
  schoolName: string;
}): (SettingsPage & { href: `/settings/${string}` })[] {
  const words = useSettingWords(schoolName);

  return groupSettings(areas)
    .flat()
    .flatMap((setting) =>
      setting === "contract" ? [] : [{ ...words[setting], href: `/settings/${setting}` as const }],
    );
}
