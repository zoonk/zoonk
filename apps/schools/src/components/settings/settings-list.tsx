import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ClockIcon, EyeIcon, KeyRoundIcon, type LucideIcon, SchoolIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Row = { href: string; icon: LucideIcon; label: string };

/** Each page of the settings this person may open. */
export function SettingsList({ areas, school }: { areas: SchoolAreas; school: string }) {
  const t = useExtracted();
  const isTheirs = areas.settings === "change";

  const rows = [
    isTheirs && { href: "/settings/school", icon: SchoolIcon, label: school },
    isTheirs && {
      href: "/settings/students",
      icon: KeyRoundIcon,
      label: t("How students sign in"),
    },
    areas.roles && { href: "/settings/roles", icon: EyeIcon, label: t("Who sees what") },
    areas.history && { href: "/settings/history", icon: ClockIcon, label: t("History") },
  ].filter((row): row is Row => Boolean(row));

  return (
    <ListGroup>
      {rows.map(({ href, icon: Icon, label }) => (
        <ListRowLink href={href} key={href}>
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

export function SettingsListSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-14 items-center gap-3">
      <Skeleton className="size-5 rounded-md" />
      <Skeleton className="h-4 w-40 rounded-sm" />
    </div>
  );
}
