import { canChangeRules, canKeepClasses } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import {
  BookOpenIcon,
  CalendarDaysIcon,
  ClockIcon,
  EyeIcon,
  KeyRoundIcon,
  type LucideIcon,
  SchoolIcon,
  ToggleRightIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

type Row = { href: string; icon: LucideIcon; label: string };

/** Each page of the settings this person may open. */
export function SettingsList({ areas, school }: { areas: SchoolAreas; school: string }) {
  const t = useExtracted();
  const isTheirs = canChangeRules(areas);

  const rows = [
    isTheirs && { href: "/settings/school", icon: SchoolIcon, label: school },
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
    isTheirs && {
      href: "/settings/tools",
      icon: ToggleRightIcon,
      label: t({
        description: "A school's settings: which parts of the app it uses.",
        message: "What your school uses",
      }),
    },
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

const ROWS = ["w-40", "w-44", "w-24", "w-36"];

export function SettingsListSkeleton() {
  return (
    <ListGroup aria-hidden="true">
      {ROWS.map((width) => (
        <ListRow className="items-center" key={width}>
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <ListRowContent>
            <Skeleton className={`${width} h-3.5 rounded-sm`} />
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}
