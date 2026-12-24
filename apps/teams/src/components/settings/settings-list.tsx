import { getCompanyPath } from "@/lib/company-paths";
import { OWN_COURSES_PATH } from "@/lib/library-paths";
import { getRoles } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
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
import { getExtracted } from "next-intl/server";

type Row = { icon: LucideIcon; label: string; path: string; value?: string };

/** Each setting with its answer beside it. A page that adds one adds its row here. */
export async function SettingsList({ company }: { company: MyCompany }) {
  const [t, roles] = await Promise.all([getExtracted(), getRoles(company.address)]);
  const count = (role: string) => roles.find((row) => row.role === role)?.people ?? 0;

  const rows: Row[] = [
    { icon: BuildingIcon, label: t("Company"), path: "/settings/company", value: company.name },
    {
      icon: KeyRoundIcon,
      label: t({ description: "Setting: which role each person has.", message: "Who does what" }),
      path: "/settings/roles",
      value: t({
        description: "Beside a setting: how many people run a company's training and lead teams.",
        message: "{runs} run it, {leads} lead",
        values: { leads: String(count("leads")), runs: String(count("runs") + count("owns")) },
      }),
    },
    { icon: LogInIcon, label: t("Signing in"), path: "/settings/signing-in" },
    {
      icon: ClockIcon,
      label: t({
        description: "The page of the hours a company's messages may arrive in.",
        message: "When we write to people",
      }),
      path: "/settings/hours",
    },
    {
      icon: EyeIcon,
      label: t({
        description: "Setting: the page that tells people what the company sees of them.",
        message: "What people are told",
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
    ...(company.role === "owns"
      ? [{ icon: CreditCardIcon, label: t("Plan and bills"), path: "/settings/billing" }]
      : []),
    { icon: DownloadIcon, label: t("Your data"), path: "/settings/data" },
    { icon: HistoryIcon, label: t("History"), path: "/settings/history" },
  ];

  return (
    <ListGroup>
      {rows.map(({ icon: Icon, label, path, value }) => (
        <ListRowLink href={getCompanyPath(company.address, path)} key={path}>
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
          {value && <ListRowTrailing>{value}</ListRowTrailing>}
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
