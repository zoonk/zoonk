import { canChangeRules, canKeepClasses, canSeeContract, canTakeRecords } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { getSchoolTools } from "@zoonk/core/schools/settings/get-settings";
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
import { getExtracted } from "next-intl/server";
import { ContractRow } from "./contract-row";

type Row = { href: string; icon: LucideIcon; label: string };

/** A teacher alone has no tools to turn off. */
async function hasTools(schoolId: string): Promise<boolean> {
  const answer = await getSchoolTools({ schoolId });
  return answer.status === "ready" && answer.data.tools.length > 0;
}

/** Each page of the settings this person may open. */
export async function SettingsList({
  areas,
  school,
}: {
  areas: SchoolAreas;
  school: { id: string; name: string };
}) {
  const isTheirs = canChangeRules(areas);
  const [t, choosesTools] = await Promise.all([getExtracted(), isTheirs && hasTools(school.id)]);

  const rows = [
    isTheirs && { href: "/settings/school", icon: SchoolIcon, label: school.name },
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
    choosesTools && {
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
    isTheirs && {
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
      {canSeeContract(areas) && <ContractRow schoolId={school.id} />}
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
