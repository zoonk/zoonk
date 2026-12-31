import { OWN_COURSES_PATH } from "@/lib/library-paths";
import {
  BellIcon,
  BuildingIcon,
  CreditCardIcon,
  DatabaseIcon,
  EyeIcon,
  HistoryIcon,
  type LucideIcon,
  MicIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

type SettingsPlace = {
  icon: LucideIcon;
  /** The one it's opened from, for a page the list leaves out and the search finds. */
  inside?: string;
  label: string;
  path: string;
};

export const AI_PATH = "/settings/ai";
export const BILLING_PATH = "/settings/billing";
export const DATA_PATH = "/settings/data";
export const HISTORY_PATH = "/settings/history";
export const OWN_AI_PATH = "/settings/your-ai";
export const ROLES_PATH = "/settings/roles";

/** A page that adds a setting adds it here. The first opens by itself where the list has room beside it. */
export function useSettingsPlaces(): SettingsPlace[] {
  const t = useExtracted();

  return [
    { icon: BuildingIcon, label: t("Company"), path: "/settings/company" },
    {
      icon: UsersIcon,
      label: t({ description: "Setting: which role each person has.", message: "Who does what" }),
      path: ROLES_PATH,
    },
    {
      icon: UsersIcon,
      inside: ROLES_PATH,
      label: t({
        description:
          "Setting: who at a company may learn any subject they pick, on the company's plan.",
        message: "Who can learn anything they want",
      }),
      path: OWN_COURSES_PATH,
    },
    {
      icon: BellIcon,
      label: t({
        description: "The page of the hours a company's messages may arrive in.",
        message: "Reminders",
      }),
      path: "/settings/hours",
    },
    {
      icon: MicIcon,
      label: t({
        description:
          "Setting: practice calls and chats and our help in a lesson, each on or off, and what they cost.",
        message: "Practice and AI",
      }),
      path: AI_PATH,
    },
    {
      icon: SparklesIcon,
      label: t({
        description: "Title over what a company lets its own AI, such as Claude, do.",
        message: "Your own AI",
      }),
      path: OWN_AI_PATH,
    },
    { icon: CreditCardIcon, label: t("Plan and bills"), path: BILLING_PATH },
    {
      icon: EyeIcon,
      label: t({
        description:
          "[privacy-settings] Setting: the page that tells people what the company sees of them.",
        id: "settingsPrivacy",
        message: "Privacy",
      }),
      path: "/settings/notice",
    },
    { icon: DatabaseIcon, label: t("Your data"), path: DATA_PATH },
    { icon: HistoryIcon, inside: DATA_PATH, label: t("Change history"), path: HISTORY_PATH },
  ];
}
