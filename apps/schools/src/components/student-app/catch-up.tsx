"use client";

import { type DayItem, type StudentDay } from "@zoonk/core/schools/student/day-contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { ItemRow } from "./item-row";
import { useOpenItem } from "./use-open-item";

function StartFirst({ item }: { item: DayItem }) {
  const t = useExtracted();
  const { href, isOpening, open } = useOpenItem(item);

  const label = item.isStarted
    ? t({ description: "Goes on with work already begun.", message: "Continue" })
    : t({ description: "[start-button] Begins a lesson, a practice or a task.", message: "Start" });

  return (
    <BottomBar>
      {href ? (
        <EnterLink href={href}>{label}</EnterLink>
      ) : (
        <EnterButton busy={isOpening} onClick={open}>
          {label}
        </EnterButton>
      )}
    </BottomBar>
  );
}

/** What the class did on each day they weren't here, in order. What they've done since is gone from it. */
export function CatchUp({
  days,
  today,
}: {
  days: NonNullable<StudentDay["catchUp"]>;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [first] = days.flatMap(({ items }) => items);

  if (!first) {
    return (
      <p className="flex items-center gap-2.5 text-base">
        <DoneMark className="size-5" />
        {t({
          description: "A student who was away has done everything their class did.",
          message: "You’re back with your class",
        })}
      </p>
    );
  }

  return (
    <>
      {days.map(({ day, items }) => (
        <PageSection key={day}>
          <PageSectionTitle>
            {formatIsoDate({ isoDate: day, locale, role: "weekday", today })}
          </PageSectionTitle>
          <ListGroup>
            {items.map((item) => (
              <ItemRow
                end={item.minutes ? t("{minutes, number} min", { minutes: item.minutes }) : null}
                item={item}
                key={item.key}
              />
            ))}
          </ListGroup>
        </PageSection>
      ))}
      <StartFirst item={first} />
    </>
  );
}
