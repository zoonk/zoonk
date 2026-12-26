"use client";

import { useChange } from "@/lib/use-change";
import { addDaysAction, removeDaysAction } from "@/lib/year-actions";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { formatIsoDate, formatIsoDateRange } from "@zoonk/utils/date-format";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type DayGroup } from "./group-days";

function useDates() {
  const locale = useAppLocale();
  const today = useIsoToday();

  return ({ ends, starts }: Pick<DayGroup, "ends" | "starts">) =>
    ends === starts
      ? formatIsoDate({ isoDate: starts, locale, today, weekday: true })
      : formatIsoDateRange({ end: ends, locale, start: starts, today });
}

function useKindName() {
  const t = useExtracted();

  return (kind: DayGroup["kind"]): string =>
    ({
      event: t({ description: "Something happening on a day with class.", message: "Event" }),
      holiday: t("Holiday"),
      "make-up": t("Day made up"),
      "no-class": t("No class"),
    })[kind];
}

function DayRow({
  canChange,
  group,
  yearId,
}: {
  canChange: boolean;
  group: DayGroup;
  yearId: string;
}) {
  const t = useExtracted();
  const toDates = useDates();
  const toName = useKindName();
  const { change, pending } = useChange();
  const { ends, kind, own, starts, title } = group;
  const name = title ?? toName(kind);
  const [first] = own;

  function putBack() {
    change(() =>
      addDaysAction({
        for: first?.for,
        from: starts,
        kind: first?.kind ?? "no-class",
        title: first?.title,
        to: ends,
        yearId,
      }),
    );
  }

  function remove() {
    change(() => removeDaysAction({ days: own, yearId }), {
      onDone: () =>
        showSuccessToast(t("{name} removed", { name }), { label: t("Undo"), onClick: putBack }),
    });
  }

  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{toDates(group)}</ListRowTrailing>
      {canChange && own.length > 0 ? (
        <Button
          aria-label={t("Remove {name}", { name })}
          busy={pending}
          edge="end"
          onClick={remove}
          size="icon-sm"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : (
        canChange && <ListRowChevronSpace />
      )}
    </ListRow>
  );
}

/** The year's days off by name, so nobody has to read them off the squares. */
export function DayList({
  canChange,
  groups,
  yearId,
}: {
  canChange: boolean;
  groups: readonly DayGroup[];
  yearId: string;
}) {
  const t = useExtracted();
  const hasActions = canChange && groups.some(({ own }) => own.length > 0);

  return (
    groups.length > 0 && (
      <PageSection className="max-w-column">
        <PageSectionTitle>
          {t({
            description: "Over a school year's holidays, days off, days made up and events.",
            message: "Special days",
          })}
        </PageSectionTitle>
        <ListGroup>
          {groups.map((group) => (
            <DayRow
              canChange={hasActions}
              group={group}
              key={`${group.kind} ${group.starts} ${group.title}`}
              yearId={yearId}
            />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
