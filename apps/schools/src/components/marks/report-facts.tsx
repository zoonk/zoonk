"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { getClassWorkPath, getGivenPath, getStudentPath } from "@/lib/school-paths";
import { type ClassReports } from "@zoonk/core/schools/marks/get-marks";
import { pickScale } from "@zoonk/core/schools/marks/kind-scale";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { formatIsoDate } from "@zoonk/utils/date-format";
import {
  CheckIcon,
  ClipboardListIcon,
  FileCheckIcon,
  type LucideIcon,
  SproutIcon,
  StarIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useMarkText } from "./mark-text";

type Student = ClassReports["students"][number];
type Fact = Student["facts"][number];

const SKILL_ICONS = { sortedOut: CheckIcon, strong: StarIcon, working: SproutIcon } as const;

type FactRow = {
  end: string | null;
  href: Parameters<typeof ListRowLink>[0]["href"] | null;
  icon: LucideIcon;
  title: string;
};

function useFactRow(reports: ClassReports, student: Student): (fact: Fact) => FactRow {
  const t = useExtracted();
  const locale = useAppLocale();
  const toText = useMarkText();
  const format = useFormatNumber();

  const skillWords = {
    strong: t("Solid"),
    working: t({ description: "A skill a student is still learning.", message: "Still learning" }),
  };

  return (fact) => {
    if (fact.is === "skill") {
      return {
        end:
          fact.how === "sortedOut"
            ? fact.on && formatIsoDate({ isoDate: fact.on, locale, today: fact.on })
            : skillWords[fact.how],
        href: getStudentPath(student.personId),
        icon: SKILL_ICONS[fact.how],
        title: reports.skills[fact.skillId] ?? "",
      };
    }

    const { assignmentId, from, kind, title, value } = fact;
    const isHomework = kind === "homework";
    const work = assignmentId ? getGivenPath(assignmentId) : null;

    return {
      end: from
        ? t("{points} of {all}", { all: format(from.outOf), points: format(from.points) })
        : toText(pickScale({ ...reports, gradeKey: student.gradeKey, kind }), value),
      href: isHomework ? getClassWorkPath(reports.classId) : work,
      icon: isHomework ? ClipboardListIcon : FileCheckIcon,
      title,
    };
  };
}

/** What the term's record says of a student, beside what's written about them. Each opens where it's from. */
export function ReportFacts({
  onlyFacts,
  reports,
  student,
}: {
  onlyFacts: boolean;
  reports: ClassReports;
  student: Student;
}) {
  const t = useExtracted();
  const toRow = useFactRow(reports, student);

  if (student.facts.length === 0) {
    return onlyFacts ? (
      <CoverShelf>
        <SchoolCover ground="calm" picture={getKindPicture("grades")} title={t("No grades yet")} />
      </CoverShelf>
    ) : null;
  }

  const rows = student.facts.map((fact) => ({ ...toRow(fact), id: fact.id }));
  const hasLinks = rows.some(({ href }) => href);

  return (
    <QuietDisclosure
      defaultOpen={onlyFacts}
      key={student.enrollmentId}
      label={t("What {name} did", { name: student.name.short })}
    >
      <ListGroup>
        {rows.map(({ end, href, icon: Icon, id, title }) => {
          const inside = (
            <>
              <ListRowIcon>
                <Icon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
              </ListRowContent>
              {end && <ListRowTrailing>{end}</ListRowTrailing>}
            </>
          );

          return href ? (
            <ListRowLink href={href} key={id}>
              {inside}
            </ListRowLink>
          ) : (
            <ListRow className="items-center" key={id}>
              {inside}
              {hasLinks && <ListRowChevronSpace />}
            </ListRow>
          );
        })}
      </ListGroup>
    </QuietDisclosure>
  );
}
