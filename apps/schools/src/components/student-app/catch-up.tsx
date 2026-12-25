"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  type DayItem,
  type MissedClass,
  type StudentDay,
} from "@zoonk/core/schools/student/day-contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { BoardTiles } from "../board-photos/photo-tiles";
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

/** A class with nothing to do about it: its topic, and what was on the board. */
function MissedClassRow({
  languages,
  missed: { photos, sessionId, subject, title },
}: {
  languages: string[];
  missed: MissedClass;
}) {
  const language = useAppLocale();

  return (
    <ListRow>
      <ListRowLeading className={cn(photos.length > 0 && "row-first-line self-start")}>
        <SubjectGlyph subject={getSchoolSubject(subject.key)} />
      </ListRowLeading>
      <ListRowContent className="gap-2.5">
        <ListRowTitle>
          {title ? (
            <ItemLine text={title} />
          ) : (
            readName({ language, languages, name: subject.name })
          )}
        </ListRowTitle>
        {photos.length > 0 && <BoardTiles board={{ photos, sessionId }} />}
      </ListRowContent>
    </ListRow>
  );
}

/** What the class did on each day they weren't here, in order. What they've done since is gone from it. */
export function CatchUp({
  days,
  languages,
  today,
}: {
  days: NonNullable<StudentDay["catchUp"]>;
  languages: string[];
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [first] = days.flatMap(({ items }) => items);

  if (days.length === 0) {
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
      {days.map(({ classes, day, items }) => (
        <PageSection key={day}>
          <PageSectionTitle>
            {formatIsoDate({ isoDate: day, locale, role: "weekday", today })}
          </PageSectionTitle>
          <ListGroup>
            {classes.map((one) => (
              <MissedClassRow key={one.sessionId} languages={languages} missed={one} />
            ))}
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
      {first && <StartFirst item={first} />}
    </>
  );
}
