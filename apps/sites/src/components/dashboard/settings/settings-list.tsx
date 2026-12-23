import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  AppWindowIcon,
  BotIcon,
  CreditCardIcon,
  HistoryIcon,
  LanguagesIcon,
  LinkIcon,
  type LucideIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

type Row = { href: string; icon: LucideIcon; label: string; value?: string };

/** Each setting with what it's set to. A person sees the ones they can open. */
export function SettingsList({
  address,
  canManage,
  isOwner,
  languages,
  members,
}: {
  address: string;
  canManage: boolean;
  isOwner: boolean;
  languages: number;
  members: number;
}) {
  const t = useExtracted();

  const rows = [
    { href: "/dashboard/settings/page", icon: AppWindowIcon, label: t("Your page") },
    canManage && {
      href: "/dashboard/settings/languages",
      icon: LanguagesIcon,
      label: t({
        description: "[language-list] The languages a company's page is in.",
        id: "languageList",
        message: "Languages",
      }),
      value: String(languages),
    },
    isOwner && {
      href: "/dashboard/settings/domain",
      icon: LinkIcon,
      label: t({
        description: "Where a company's page lives, such as acme.zoonk.app.",
        message: "Address",
      }),
      value: address,
    },
    {
      href: "/dashboard/settings/team",
      icon: UsersIcon,
      label: t({ description: "The people who manage a company's page.", message: "Team" }),
      value: String(members),
    },
    { href: "/dashboard/changes", icon: HistoryIcon, label: t("Changes") },
    { href: "/dashboard/settings/ai-tools", icon: BotIcon, label: t("Your AI tools") },
    isOwner && { href: "/dashboard/settings/billing", icon: CreditCardIcon, label: t("Billing") },
  ].filter((row): row is Row => Boolean(row));

  return (
    <ListGroup>
      {rows.map(({ href, icon: Icon, label, value }) => (
        <ListRowLink href={href} key={href}>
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
