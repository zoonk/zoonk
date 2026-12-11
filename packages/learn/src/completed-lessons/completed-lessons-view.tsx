"use client";

import {
  COMPLETED_LESSON_PAGE_SIZE,
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DetailContent } from "../_components/detail-page";
import { ListGroup } from "../_components/list-group";
import { PageTab, PageTabsScroll } from "../_components/page-tabs";
import { type LessonSaves } from "../saved-lessons/use-lesson-saves";
import { GroupDot, type GroupTones, LessonRow } from "./completed-lesson-row";

export type CompletedLessonsHrefs = {
  /** The list with only one group's lessons; null is every lesson. */
  group: (key: string | null) => string;
  lesson: (lessonId: string) => string;
};

export function useGroupsTitle(kind: CompletedLessonFilter["kind"]): string {
  const t = useExtracted();

  if (kind === "subjects") {
    return t("Subjects");
  }

  return kind === "modules" ? t("Modules") : t("Phases");
}

/** Every tab and group is on the page already, so switching loads nothing and moves nothing. */
export function showView(href: string) {
  globalThis.history.pushState(null, "", href);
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
            <span className="truncate">{tab.name}</span>
          </span>
        )}
      </PageTab>
    );
  });
}

/** Newest first, each lesson's day at its row's end. A new group starts from its newest again. */
function LessonList({
  hrefs,
  lessons,
  saves,
  tones,
}: {
  hrefs: CompletedLessonsHrefs;
  lessons: readonly CompletedLesson[];
  saves: LessonSaves;
  tones: GroupTones;
}) {
  const t = useExtracted();
  const [shown, setShown] = useState(COMPLETED_LESSON_PAGE_SIZE);

  return (
    <>
      {lessons.length > 0 && (
        <ListGroup as="ul">
          {lessons.slice(0, shown).map((lesson) => (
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
      )}

      {lessons.length > shown && (
        <Button
          className="self-start"
          onClick={() => setShown(shown + COMPLETED_LESSON_PAGE_SIZE)}
          variant="outline"
        >
          {t("Show more")}
        </Button>
      )}
    </>
  );
}

export function CompletedLessonsView({
  filter,
  group,
  groupsTitle,
  hrefs,
  lessons,
  saves,
  tones,
}: {
  filter: CompletedLessonFilter | null;
  group: string | null;
  groupsTitle: string;
  hrefs: CompletedLessonsHrefs;
  lessons: readonly CompletedLesson[];
  saves: LessonSaves;
  tones: GroupTones;
}) {
  const t = useExtracted();
  const listed = group ? lessons.filter((lesson) => lesson.group === group) : lessons;

  return (
    <>
      {filter && (
        <PageTabsScroll className="min-[72rem]:hidden" label={groupsTitle}>
          <GroupTabs current={group} filter={filter} hrefs={hrefs} tones={tones} />
        </PageTabsScroll>
      )}

      <DetailContent>
        {lessons.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {t("Lessons you finish show up here, so you can do them again anytime.")}
          </p>
        )}

        <LessonList hrefs={hrefs} key={group} lessons={listed} saves={saves} tones={tones} />
      </DetailContent>
    </>
  );
}
