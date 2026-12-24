import { getCompanyPath } from "@/lib/company-paths";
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
  CreditCardIcon,
  DownloadIcon,
  EyeIcon,
  HistoryIcon,
  KeyRoundIcon,
  LogInIcon,
  type LucideIcon,
  SparklesIcon,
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
      icon: EyeIcon,
      label: t({
        description: "Setting: the page that tells people what the company sees of them.",
        message: "What people are told",
      }),
      path: "/settings/notice",
    },
    ...(company.role === "owns"
      ? [{ icon: CreditCardIcon, label: t("Plan and bills"), path: "/settings/billing" }]
      : []),
    { icon: SparklesIcon, label: t("Artificial intelligence"), path: "/settings/ai" },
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
