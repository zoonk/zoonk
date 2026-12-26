import { OWN_COURSES_PATH } from "@/lib/library-paths";
import { runsCompany } from "@/lib/places";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  BuildingIcon,
  ClockIcon,
  CreditCardIcon,
  DownloadIcon,
  EyeIcon,
  HistoryIcon,
  KeyRoundIcon,
  LogInIcon,
  type LucideIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

type SettingsPlace = { icon: LucideIcon; label: string; path: string };

export const ROLES_PATH = "/settings/roles";
export const COMPANY_FACTS_PATH = "/settings/company";

/** A page that adds a setting adds it here. */
export function useSettingsPlaces({ role }: Pick<MyCompany, "role">): SettingsPlace[] {
  const t = useExtracted();

  return [
    { icon: BuildingIcon, label: t("Company"), path: COMPANY_FACTS_PATH },
    {
      icon: KeyRoundIcon,
      label: t({ description: "Setting: which role each person has.", message: "Who does what" }),
      path: ROLES_PATH,
    },
    { icon: LogInIcon, label: t("Logging in"), path: "/settings/signing-in" },
    {
      icon: ClockIcon,
      label: t({
        description: "The page of the hours a company's messages may arrive in.",
        message: "Reminders",
      }),
      path: "/settings/hours",
    },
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
    {
      icon: UsersIcon,
      label: t({
        description:
          "Setting: who at a company may learn any subject they pick, on the company's plan.",
        message: "Who can learn anything they want",
      }),
      path: OWN_COURSES_PATH,
    },
    { icon: SparklesIcon, label: t("Artificial intelligence"), path: "/settings/ai" },
    // Whoever runs it reads there who sees them.
    ...(runsCompany({ role })
      ? [{ icon: CreditCardIcon, label: t("Plan and bills"), path: "/settings/billing" }]
      : []),
    { icon: DownloadIcon, label: t("Your data"), path: "/settings/data" },
    { icon: HistoryIcon, label: t("Change history"), path: "/settings/history" },
  ];
}
