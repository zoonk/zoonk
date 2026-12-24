"use client";

import { changeQuietHoursAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionFooter, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { MoonStarIcon, SunIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";

const EVENING = ["18:00", "19:00", "20:00", "21:00", "22:00"];
const MORNING = ["06:00", "06:30", "07:00", "07:30", "08:00"];

type Hours = { from: string; to: string };

/** When no phone rings, except about a child who isn't there. */
export function QuietHours({ hours, schoolId }: { hours: Hours; schoolId: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change } = useChange();
  const [shown, show] = useOptimistic(hours);

  const save = (next: Hours) =>
    change(() => changeQuietHoursAction({ quietHours: next, schoolId }), {
      show: () => show(next),
    });

  const rows = [
    {
      icon: MoonStarIcon,
      label: t({
        description: "The hour a school's messages stop for the day.",
        message: "Starts",
      }),
      name: "from",
      times: EVENING,
    },
    {
      icon: SunIcon,
      label: t({ description: "The hour a school's messages go out again.", message: "Ends" }),
      name: "to",
      times: MORNING,
    },
  ] as const;

  return (
    <PageSection>
      <PageSectionTitle>{t("No messages at night")}</PageSectionTitle>
      <ListGroup>
        {rows.map(({ icon: Icon, label, name, times }) => (
          <ListRow className="items-center" key={name}>
            <ListRowIcon>
              <Icon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{label}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">
              <NativeSelect
                aria-label={label}
                onChange={({ target: { value } }) => save({ ...shown, [name]: value })}
                size="sm"
                value={shown[name]}
              >
                {[...new Set([...times, shown[name]])].toSorted().map((time) => (
                  <NativeSelectOption key={time} value={time}>
                    {formatTimeOfDay({ locale, time })}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
      <PageSectionFooter>
        {t("If a child isn’t at school, we tell their family anyway.")}
      </PageSectionFooter>
    </PageSection>
  );
}
