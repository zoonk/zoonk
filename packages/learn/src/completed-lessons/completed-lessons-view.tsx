"use client";

import {
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { CollectionPreview } from "../_components/collection-preview";
import { DetailContent } from "../_components/detail-page";
import { ListGroup } from "../_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { PageTab, PageTabs } from "../_components/page-tabs";
import { useFormatIsoDate } from "../_utils/iso-date";
import { type LessonSaves } from "../saved-lessons/use-lesson-saves";
import { GroupDot, type GroupTones, LessonRow } from "./completed-lesson-row";

export type CompletedLessonsHrefs = {
  /** The list with only one group's lessons; null is every lesson. */
  group: (key: string | null) => string;
  lesson: (lessonId: string) => string;
};

const MONTH_LENGTH = "YYYY-MM".length;

function groupByMonth(lessons: readonly CompletedLesson[]) {
  return [...Map.groupBy(lessons, (lesson) => lesson.finishedOn.slice(0, MONTH_LENGTH)).entries()];
}

export function useGroupsTitle(kind: CompletedLessonFilter["kind"]): string {
  const t = useExtracted();

  if (kind === "subjects") {
    return t("Subjects");
  }

  return kind === "modules" ? t("Modules") : t("Phases");
}

export function showView(href: string) {
  globalThis.history.pushState(null, "", href);
}

/** Each lesson's day ends its row, so a month's lessons read as one list however few a day has. */
function MonthSection({
  hrefs,
  lessons,
  month,
  saves,
  tones,
}: {
  hrefs: CompletedLessonsHrefs;
  lessons: readonly CompletedLesson[];
  month: string;
  saves: LessonSaves | null;
  tones: GroupTones;
}) {
  const formatDate = useFormatIsoDate();
  const titleId = `lessons-${month}`;

  return (
    <PageSection aria-labelledby={titleId}>
      <PageSectionHeader>
        <PageSectionTitle className="first-letter:uppercase" id={titleId}>
          {formatDate(`${month}-01`, "sentenceMonth")}
        </PageSectionTitle>
        <PageSectionDetail>{lessons.length}</PageSectionDetail>
      </PageSectionHeader>

      <ListGroup as="ul">
        {lessons.map((lesson) => (
          <li key={lesson.lessonId}>
            <LessonRow
              href={hrefs.lesson(lesson.lessonId)}
              lesson={lesson}
              saves={saves}
              tones={tones}
            />
          </li>
        ))}
      </ListGroup>
    </PageSection>
  );
}

export function GroupTabs({
  current,
  filter,
  hrefs,
  row = false,
  tones,
}: {
  current: string | null;
  filter: CompletedLessonFilter;
  hrefs: CompletedLessonsHrefs;
  row?: boolean;
  tones: GroupTones;
}) {
  const t = useExtracted();

  const tabs: { key: string | null; lessons: number; name: string }[] = [
    {
      key: null,
      lessons: filter.total,
      name: t({
        description:
          "[completed-lessons-filter] The first choice of the filter on the Completed tab of Your lessons, before the subjects: every lesson.",
        id: "completedLessonsAll",
        message: "All",
      }),
    },
    ...filter.groups,
  ];

  return tabs.map((tab) => {
    const href = hrefs.group(tab.key);

    return (
      <PageTab
        count={tab.lessons}
        current={tab.key === current}
        href={href}
        key={tab.key ?? ""}
        onSelect={() => showView(href)}
        row={row}
      >
        {tab.key === null ? (
          tab.name
        ) : (
          <span className="flex min-w-0 items-center gap-2">
            <GroupDot tone={tones.get(tab.key)} />
            <span className={row ? "truncate" : undefined}>{tab.name}</span>
          </span>
        )}
      </PageTab>
    );
  });
}

export type CompletedList = {
  lessons: readonly CompletedLesson[];
  more: { busy: boolean; failed: boolean; show: () => void } | null;
};

export function CompletedLessonsView({
  filter,
  group,
  groupsTitle,
  hrefs,
  list,
  saves,
  tones,
}: {
  filter: CompletedLessonFilter | null;
  group: string | null;
  groupsTitle: string;
  hrefs: CompletedLessonsHrefs;
  list: CompletedList;
  saves: LessonSaves | null;
  tones: GroupTones;
}) {
  const t = useExtracted();
  const { lessons, more } = list;

  return (
    <>
      {filter && (
        <PageTabs className="min-[72rem]:hidden" label={groupsTitle}>
          <GroupTabs current={group} filter={filter} hrefs={hrefs} tones={tones} />
        </PageTabs>
      )}

      <DetailContent>
        {lessons.length === 0 && !more && (
          <>
            <p className="text-muted-foreground text-sm">
              {t("Lessons you finish show up here, so you can do them again anytime.")}
            </p>
            <CollectionPreview kind="lessons" />
          </>
        )}

        {groupByMonth(lessons).map(([month, monthLessons]) => (
          <MonthSection
            hrefs={hrefs}
            key={month}
            lessons={monthLessons}
            month={month}
            saves={saves}
            tones={tones}
          />
        ))}

        {more &&
          (lessons.length === 0 && more.busy ? (
            <Spinner className="self-center" />
          ) : (
            <div className="flex flex-col items-start gap-2">
              {more.failed && (
                <p className="text-muted-foreground text-sm" role="alert">
                  {t("Couldn’t load the list.")}
                </p>
              )}
              <Button busy={more.busy} onClick={more.show} variant="outline">
                {more.failed ? t("Try again") : t("Show more")}
              </Button>
            </div>
          ))}
      </DetailContent>
    </>
  );
}
