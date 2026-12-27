"use client";

import { changeCalmTimeAction } from "@/lib/marks-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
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
  const { change } = useChange();
  const [shown, show] = useOptimistic(calmTime);

  const say = (time: string) => formatTimeOfDay({ locale, time });

  const label = t("Students see them at");

  return (
    <PageSection>
      <PageSectionTitle>{t("When results come out")}</PageSectionTitle>
      <ListGroup>
        <ListRow className="items-center">
          <ListRowIcon>
            <MoonStarIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {canChange ? (
              <NativeSelect
                aria-label={label}
                onChange={({ target: { value } }) =>
                  change(() => changeCalmTimeAction({ calmTime: value, schoolId }), {
                    show: () => show(value),
                  })
                }
                size="sm"
                value={shown}
              >
                {HOURS.map((hour) => (
                  <NativeSelectOption key={hour} value={hour}>
                    {say(hour)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              say(shown)
            )}
          </ListRowTrailing>
        </ListRow>
        {hasFamilies && (
          <ListRow className="items-center">
            <ListRowIcon />
            <ListRowContent>
              <ListRowTitle>{t("Families, two hours later")}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        )}
      </ListGroup>
    </PageSection>
  );
}
