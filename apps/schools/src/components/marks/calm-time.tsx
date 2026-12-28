"use client";

import { changeCalmTimeAction } from "@/lib/marks-actions";
import { useSettingChange } from "@/lib/use-setting-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { MoonStarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";

const HOURS = ["15:00", "16:00", "17:00", "18:00", "19:00"];

/** The hour of the day marks come out, for the whole school. */
export function CalmTime({
  calmTime,
  canChange,
  hasFamilies,
  schoolId,
}: {
  calmTime: string;
  canChange: boolean;
  hasFamilies: boolean;
  schoolId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change } = useSettingChange();
  const [shown, show] = useOptimistic(calmTime);

  const say = (time: string) => formatTimeOfDay({ locale, time });

  const label = t("Students see them at");
  const families = hasFamilies ? t("Families, two hours later") : undefined;

  return (
    <PageSection>
      <PageSectionTitle>{t("When results come out")}</PageSectionTitle>
      <ListGroup>
        {canChange ? (
          <SelectRow
            description={families}
            icon={<MoonStarIcon aria-hidden="true" />}
            label={label}
            onChange={(hour) =>
              change(() => changeCalmTimeAction({ calmTime: hour, schoolId }), {
                show: () => show(hour),
              })
            }
            shown={say(shown)}
            value={shown}
          >
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {say(hour)}
              </option>
            ))}
          </SelectRow>
        ) : (
          <ListRow className="items-center">
            <ListRowIcon>
              <MoonStarIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{label}</ListRowTitle>
              {families && <ListRowDescription>{families}</ListRowDescription>}
            </ListRowContent>
            <ListRowTrailing className="font-sans">{say(shown)}</ListRowTrailing>
          </ListRow>
        )}
      </ListGroup>
    </PageSection>
  );
}
