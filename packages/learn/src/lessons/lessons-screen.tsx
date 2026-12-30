"use client";

import {
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { DetailAsideSection, DetailContent, DetailLayout } from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import { PageTab, PageTabs, PageTabsColumn, PageTabsGroup } from "../_components/page-tabs";
import { getGroupTones } from "../completed-lessons/completed-lesson-row";
import {
  type CompletedLessonsHrefs,
  CompletedLessonsView,
  type CompletedList,
  GroupTabs,
  useGroupsTitle,
} from "../completed-lessons/completed-lessons-view";
import { useLearnRoutes } from "../learn-context";
import { SavedLessonsView } from "../saved-lessons/saved-lessons-view";
import {
  type LessonSaves,
  type SaveLesson,
  useLessonSaves,
} from "../saved-lessons/use-lesson-saves";
import { showView } from "../shell/app-history";
import { LearnPageBar } from "../shell/learn-bar";

export type LessonsTab = "completed" | "saved";

export function readLessonsTab(value: unknown): LessonsTab | null {
  return value === "completed" || value === "saved" ? value : null;
}

export type LessonsHrefs = {
  back: string;
  completed: CompletedLessonsHrefs;
  savedLesson: (lessonId: string) => string;
  tab: (tab: LessonsTab) => string;
};

const GROUPS_TITLE_ID = "lessons-groups";

/** Lessons saved on this visit, the newest save first, as the page lists them once reloaded. */
function useNewestSavedFirst(ids: readonly string[]): readonly string[] {
  const [order, setOrder] = useState(ids);

  const next = [
    ...ids.filter((id) => !order.includes(id)),
    ...order.filter((id) => ids.includes(id)),
  ];

  if (next.join(" ") !== order.join(" ")) {
    setOrder(next);
  }

  return next;
}

/**
 * Saved newest first: a completed lesson saved on this visit joins the saves the page was served,
 * so switching tabs shows it at once. The list keeps one identity while that set holds, since the
 * Saved tab keeps its removed rows against it.
 */
function useSavedLessons({
  completed,
  saved,
  saves,
}: {
  completed: readonly CompletedLesson[];
  saved: readonly SavedLesson[];
  saves: LessonSaves;
}): readonly SavedLesson[] {
  const served = new Set(saved.map((lesson) => lesson.lessonId));

  const savedHere = useNewestSavedFirst(
    completed
      .filter(
        (lesson) =>
          lesson.available &&
          !served.has(lesson.lessonId) &&
          saves.isSaved({ saved: lesson.saved, target: lesson.lessonId }),
      )
      .map((lesson) => lesson.lessonId),
  ).join(" ");

  return useMemo(() => {
    const byId = new Map(completed.map((lesson) => [lesson.lessonId, lesson]));

    return [
      ...savedHere.split(" ").flatMap((lessonId) => {
        const lesson = byId.get(lessonId);

        return lesson
          ? [
              {
                available: lesson.available,
                chapterTitle: lesson.chapterTitle,
                lessonId,
                title: lesson.title,
              },
            ]
          : [];
      }),
      ...saved,
    ];
  }, [completed, saved, savedHere]);
}

function LessonTabs({
  children,
  completed,
  current,
  hrefs,
  save,
  saved,
}: {
  children: (saves: LessonSaves) => React.ReactNode;
  completed: readonly CompletedLesson[];
  current: LessonsTab;
  hrefs: LessonsHrefs;
  save: SaveLesson;
  saved: readonly SavedLesson[];
}) {
  const t = useExtracted();
  const saves = useLessonSaves(save);
  const savedLessons = useSavedLessons({ completed, saved, saves });

  const tabs = [
    {
      key: "completed" as const,
      name: t({
        description:
          "[lessons-tab] A tab's name on Your lessons: the lessons the learner finished.",
        id: "lessonsCompletedTab",
        message: "Completed",
      }),
    },
    {
      key: "saved" as const,
      name: t({
        description: "[lessons-tab] A tab's name on Your lessons: the lessons the learner saved.",
        id: "lessonsSavedTab",
        message: "Saved",
      }),
    },
  ];

  return (
    <PageTabsGroup>
      <PageTabs data-slot="lessons-tabs" label={t("Your lessons")}>
        {tabs.map((view) => {
          const href = hrefs.tab(view.key);

          return (
            <PageTab
              current={view.key === current}
              href={href}
              key={view.key}
              onSelect={() => showView(href)}
            >
              {view.name}
            </PageTab>
          );
        })}
      </PageTabs>

      {current === "completed" ? (
        children(saves)
      ) : (
        <DetailContent>
          <SavedLessonsView
            hintTitle={completed[0]?.title ?? null}
            href={hrefs.savedLesson}
            lessons={savedLessons}
            saves={saves}
          />
        </DetailContent>
      )}
    </PageTabsGroup>
  );
}

export function LessonsScreen({
  completed,
  filter,
  group,
  hrefs,
  list,
  save,
  saved,
  tab,
}: {
  /** Every lesson read this visit, including ones saved in another group. */
  completed: readonly CompletedLesson[];
  filter: CompletedLessonFilter | null;
  /** The group in the page's address, which picking one changes in place. */
  group: string | null;
  hrefs: LessonsHrefs;
  list: CompletedList;
  /** Null without a goal to keep saves in, which leaves only the finished lessons. */
  save: SaveLesson | null;
  /** Newest save first. */
  saved: readonly SavedLesson[];
  /** The tab in the page's address; none is Completed. */
  tab: LessonsTab | null;
}) {
  const t = useExtracted();
  const { learn } = useLearnRoutes();
  const groupsTitle = useGroupsTitle(filter?.kind ?? "subjects");
  const current = save && tab === "saved" ? "saved" : "completed";
  const tones = getGroupTones(filter);
  const groupsBeside = current === "completed" && filter;

  const completedList = (saves: LessonSaves | null) => (
    <CompletedLessonsView
      filter={filter}
      group={group}
      groupsTitle={groupsTitle}
      hrefs={hrefs.completed}
      list={list}
      saves={saves}
      tones={tones}
    />
  );

  return (
    <DetailLayout
      aside={
        groupsBeside && (
          <DetailAsideSection title={groupsTitle} titleId={GROUPS_TITLE_ID}>
            <PageTabsColumn label={groupsTitle}>
              <GroupTabs
                current={group}
                filter={filter}
                hrefs={hrefs.completed}
                row
                tones={tones}
              />
            </PageTabsColumn>
          </DetailAsideSection>
        )
      }
      asideClassName="max-[72rem]:hidden"
      asideLabel={groupsTitle}
      keepsAsideRoom={Boolean(filter)}
      // The sidebar lists the page while it's shown, even once its last save is gone.
      bar={<LearnPageBar back={{ href: hrefs.back }} root title={t("Your lessons")} />}
      bottomBar={
        current === "completed" &&
        completed.length === 0 && (
          <BottomBar>
            <BottomBarActions>
              <EnterLink href={learn}>{t("Continue learning")}</EnterLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      data-slot="lessons"
      measure="list"
    >
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{t("Your lessons")}</DetailTitle>
        </DetailHeroText>
      </DetailHero>

      {save ? (
        <LessonTabs completed={completed} current={current} hrefs={hrefs} save={save} saved={saved}>
          {completedList}
        </LessonTabs>
      ) : (
        completedList(null)
      )}
    </DetailLayout>
  );
}
