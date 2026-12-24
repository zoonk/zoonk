import { type getSchoolData } from "@zoonk/core/schools/data/get-data";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  BookOpenIcon,
  ClockIcon,
  HeartPulseIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageCircleIcon,
  ScrollTextIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";

type Keep = Extract<
  Awaited<ReturnType<typeof getSchoolData>>,
  { status: "ready" }
>["data"]["keeps"][number];

const MONTHS_A_YEAR = 12;
/** The same everywhere: what the law of the strictest place asks. */
const SIGN_IN_MONTHS = 6;

async function toTime(months: number | null): Promise<string> {
  const t = await getExtracted();

  if (months === null) {
    return t({
      description: "How long a school's grades stay with us.",
      message: "While you use Zoonk",
    });
  }

  return months % MONTHS_A_YEAR === 0
    ? t("{count, plural, one {# year} other {# years}}", { count: months / MONTHS_A_YEAR })
    : t("{count, plural, one {# month} other {# months}}", { count: months });
}

async function KeepRow({
  after,
  icon: Icon,
  months,
  title,
}: {
  /** From when it counts, or the law that asks for it. */
  after?: string | null;
  icon: LucideIcon;
  months: number | null;
  title: string;
}) {
  return (
    <ListRow>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {after && <ListRowDescription>{after}</ListRowDescription>}
      </ListRowContent>
      <ListRowTrailing>{await toTime(months)}</ListRowTrailing>
    </ListRow>
  );
}

/** Each kind of record and when it's deleted by itself. */
export async function HowLong({ keeps }: { keeps: readonly Keep[] }) {
  const t = await getExtracted();

  const kinds: Record<Keep["kind"], { after?: string; icon: LucideIcon; title: string }> = {
    history: { icon: ClockIcon, title: t("Who saw or changed what") },
    messages: { icon: MessageCircleIcon, title: t("Messages to families") },
    notes: {
      after: t({
        description: "When a student's notes start to count.",
        message: "After the student leaves",
      }),
      icon: HeartPulseIcon,
      title: t("Notes, health and phones"),
    },
    records: { icon: ScrollTextIcon, title: t("Grades and attendance") },
    work: {
      after: t({
        description: "When a student's work starts to count.",
        message: "After the school year ends",
      }),
      icon: BookOpenIcon,
      title: t("Answers and what students hand in"),
    },
  };

  return (
    <ListGroup>
      {keeps.map(({ kind, law, months }) => (
        <KeepRow
          key={kind}
          {...kinds[kind]}
          after={law ? t("The law asks for it: {law}", { law }) : kinds[kind].after}
          months={months}
        />
      ))}
      <KeepRow
        icon={KeyRoundIcon}
        months={SIGN_IN_MONTHS}
        title={t("Who signed in, and from where")}
      />
    </ListGroup>
  );
}
