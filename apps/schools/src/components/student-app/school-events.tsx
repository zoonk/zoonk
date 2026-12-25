import { showComingDay } from "@/lib/school-clock";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CalendarIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type SchoolEvent = { day: string; title: string };

/** What the school does today or on the next day with classes, such as a fair. */
export function SchoolEvents({ events, today }: { events: readonly SchoolEvent[]; today: string }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    events.length > 0 && (
      <ListGroup>
        {events.map(({ day, title }) => (
          <ListRow key={`${day}-${title}`}>
            <ListRowIcon>
              <CalendarIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {day === today ? t("Today") : showComingDay({ day, locale, today })}
            </ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
    )
  );
}
