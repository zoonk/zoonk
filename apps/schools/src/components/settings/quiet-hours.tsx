"use client";

import { changeQuietHoursAction } from "@/lib/message-actions";
import { useSettingChange } from "@/lib/use-setting-change";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionFooter, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
  const { change } = useSettingChange();
  const [shown, show] = useOptimistic(hours);

  const save = (next: Hours) =>
    change(() => changeQuietHoursAction({ quietHours: next, schoolId }), {
      show: () => show(next),
    });

  const say = (time: string) => formatTimeOfDay({ locale, time });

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
          <SelectRow
            icon={<Icon aria-hidden="true" />}
            key={name}
            label={label}
            onChange={(time) => save({ ...shown, [name]: time })}
            shown={say(shown[name])}
            value={shown[name]}
          >
            {[...new Set([...times, shown[name]])].toSorted().map((time) => (
              <option key={time} value={time}>
                {say(time)}
              </option>
            ))}
          </SelectRow>
        ))}
      </ListGroup>
      <PageSectionFooter>
        {t("If a child isn’t at school, we tell their family anyway.")}
      </PageSectionFooter>
    </PageSection>
  );
}
