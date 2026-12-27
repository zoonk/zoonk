"use client";

import { nameGradeRange } from "@/lib/name-grades";
import { changeStartAction, openYearAction } from "@/lib/setup-actions";
import { getSetupPath } from "@/lib/setup-paths";
import { type SchoolStart } from "@zoonk/core/schools/schools/school-start";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowChevronSpace,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { safeAsync } from "@zoonk/utils/error";
import {
  BookOpenIcon,
  CalendarDaysIcon,
  FlagIcon,
  type LucideIcon,
  MapPinIcon,
  PencilIcon,
  PresentationIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { DatesForm, GradesForm, PlaceForm, type StartChange } from "./start-forms";
import { StepPage, type StepSchool } from "./step-page";
import { useLocalName } from "./use-local-name";

type Editing = "dates" | "grades" | "place";

function Fact({
  end,
  icon: Icon,
  label,
  onEdit,
}: {
  end?: string;
  icon: LucideIcon;
  label: string;
  onEdit?: () => void;
}) {
  const t = useExtracted();

  const facts = (
    <>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
      {end && <ListRowTrailing>{end}</ListRowTrailing>}
    </>
  );

  return onEdit ? (
    <ListRowButton aria-haspopup="dialog" chevron={false} onClick={onEdit}>
      {facts}
      <PencilIcon
        aria-label={t({
          description: "Opens a fact about the school to change it.",
          message: "Change",
        })}
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
    </ListRowButton>
  ) : (
    <ListRow>
      {facts}
      <ListRowChevronSpace />
    </ListRow>
  );
}

/** What the place says about how the school works, for someone who knows better to put right. */
export function ConfirmSchool({
  school,
  schoolId,
  start,
  terms,
}: {
  school: StepSchool;
  schoolId: string;
  start: SchoolStart;
  /** How many its year has, by their name there, such as "4 bimestres". */
  terms: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const today = useIsoToday();
  const toName = useLocalName(start.languages);
  const onFailed = useChangeSaveFailed();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [isSaving, startSaving] = useTransition();
  const [isOpening, startOpening] = useTransition();

  const [first, last] = [start.grades[0], start.grades.at(-1)];
  const country = new Intl.DisplayNames(locale, { type: "region" }).of(start.place.slice(0, 2));

  const days = formatIsoDateRange({ end: start.ends, locale, start: start.starts, today });

  function change(changes: StartChange) {
    startSaving(async () => {
      const { data } = await safeAsync(() => changeStartAction({ ...changes, schoolId }));

      if (data?.status === "ready") {
        setEditing(null);
        router.refresh();
      } else {
        onFailed();
      }
    });
  }

  function confirm() {
    startOpening(async () => {
      const { data } = await safeAsync(() => openYearAction(schoolId));

      if (data?.status === "ready") {
        router.push(getSetupPath(schoolId, "people"));
      } else {
        onFailed();
      }
    });
  }

  const form = { busy: isSaving, onChange: change, onClose: () => setEditing(null), start };

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={isOpening} enter={editing ? "off" : "bound"} onClick={confirm}>
              {t("Looks right")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      school={school}
      title={t("Here’s how your school works")}
    >
      <ListGroup>
        <Fact
          icon={MapPinIcon}
          label={[start.town, country].filter(Boolean).join(" · ")}
          onEdit={() => setEditing("place")}
        />
        {start.curricula.length > 0 && (
          <Fact icon={BookOpenIcon} label={start.curricula.join(", ")} />
        )}
        {first && last && (
          <Fact
            icon={PresentationIcon}
            label={nameGradeRange(toName(first.name), toName(last.name))}
            onEdit={
              start.isDone || start.allGrades.length === 0 ? undefined : () => setEditing("grades")
            }
          />
        )}
        {start.scale && (
          <Fact
            icon={FlagIcon}
            label={t({
              description: "How a school marks its students: from 0 to 10, or from F to A.",
              message: "Marks from {lowest} to {highest}",
              values: { highest: toName(start.scale.to), lowest: toName(start.scale.from) },
            })}
          />
        )}
        <Fact
          end={terms}
          icon={CalendarDaysIcon}
          label={days}
          onEdit={start.isDone ? undefined : () => setEditing("dates")}
        />
      </ListGroup>
      {!start.prepared && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under how a school's year, grades and marks work, in a country whose own rules we haven't added.",
            message: "These are the usual ones. Your school decides.",
          })}
        </p>
      )}
      <PlaceForm {...form} open={editing === "place"} />
      <GradesForm {...form} open={editing === "grades"} />
      <DatesForm {...form} open={editing === "dates"} />
    </StepPage>
  );
}
