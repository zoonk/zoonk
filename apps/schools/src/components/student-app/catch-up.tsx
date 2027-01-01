"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type MissedClass, type StudentDay } from "@zoonk/core/schools/student/day-contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { BoardTiles } from "../board-photos/photo-tiles";
import { Doors } from "../look/doors";
import { TopicPicture } from "../look/picture";
import { ItemDoor } from "./item-door";
import { StartItem } from "./start-item";

/** A class with nothing to do about it: its topic, and what was on the board. */
function MissedClassBoard({
  languages,
  missed: { photos, picture, sessionId, subject, title },
}: {
  languages: string[];
  missed: MissedClass;
}) {
  const language = useAppLocale();

  return (
    <div className="flex items-start gap-4">
      <TopicPicture
        className="size-14 shrink-0"
        languages={languages}
        picture={picture}
        size={56}
        subjectKey={subject.key}
      />
      <div className="flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-3">
        <h3 className="text-base font-medium wrap-anywhere">
          {title ? (
            <ItemLine text={title} />
          ) : (
            readName({ language, languages, name: subject.name })
          )}
        </h3>
        {photos.length > 0 && <BoardTiles board={{ photos, sessionId }} />}
      </div>
    </div>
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
      <p className="flex items-center gap-2.5 text-lg font-medium">
        <DoneMark className="size-6" />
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
        <PageSection className="gap-4" key={day}>
          <PageSectionTitle>
            {formatIsoDate({ isoDate: day, locale, role: "weekday", today })}
          </PageSectionTitle>
          {items.length > 0 && (
            <Doors>
              {items.map((item) => (
                <ItemDoor item={item} key={item.key} languages={languages} />
              ))}
            </Doors>
          )}
          {classes.map((one) => (
            <MissedClassBoard key={one.sessionId} languages={languages} missed={one} />
          ))}
        </PageSection>
      ))}
      {first && (
        <BottomBar>
          <StartItem item={first} />
        </BottomBar>
      )}
    </>
  );
}
