"use client";

import { type EntitlementTier } from "@zoonk/core/entitlements/contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  DETAIL_PRIMARY_CLASS,
  DetailAside,
  DetailContent,
  DetailLayout,
} from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import { ListGroup } from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { PageTab, PageTabs, PageTabsGroup } from "../_components/page-tabs";
import { BookmarkHint } from "../saves/bookmark-hint";
import { LearnPageBar } from "../shell/learn-bar";
import { MIND_MAP_TABS, type MindMapTab, buildStudyHref } from "./_utils/mind-map-urls";
import {
  type MindMapsPage,
  countTabs,
  groupBySubject,
  splitChapters,
} from "./_utils/mind-maps-page";
import {
  type MindMapsPageTab,
  PAGE_TABS,
  YOURS_TAB,
  type YoursTab,
  buildPageTabHref,
} from "./_utils/mind-maps-tabs";
import { type MindMapLibraryActions } from "./mind-map-actions";
import { MindMapIndex } from "./mind-map-index";
import {
  ChapterMapRow,
  LessonGroupRow,
  type LessonGroupRowData,
  SavedMapRow,
  UnavailableMapRow,
} from "./mind-map-index-rows";
import { useMindMapPlace } from "./mind-map-resume";
import { NotMadeYet, useShownStop } from "./not-made-yet";
import { MindMapsTitle, OwnMindMapsList } from "./own-mind-maps-list";
import { toSavedMapKey } from "./use-mind-map-saves";
import { type MindMapsLibrary, useMindMapsLibrary } from "./use-mind-maps-library";

export type { MindMapLimit } from "../_components/help-limit-notice";
export { type MindMapsPageTab, type YoursTab, readMindMapsPageTab } from "./_utils/mind-maps-tabs";
export type {
  MindMapActions,
  MindMapLibraryActions,
  MindMapRequestOutcome,
} from "./mind-map-actions";

export type MindMapsHrefs = { back: string; page: string; study: string };

type TabProps = { hrefs: MindMapsHrefs; library: MindMapsLibrary };

type IndexTabProps = TabProps & { subject: string | null };

function EmptyTab({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground max-w-prose text-sm" data-slot="mind-maps-empty">
      {children}
    </p>
  );
}

function StudyLink({ goalId, study, view }: { goalId: string; study: string; view: MindMapTab }) {
  const t = useExtracted();
  const place = useMindMapPlace({ goalId, view });

  return (
    <EnterLink
      className={DETAIL_PRIMARY_CLASS}
      href={buildStudyHref({ place, study, view })}
      size="lg"
    >
      {t({
        description: "Button on the Mind maps page that starts studying its maps.",
        message: "Study maps",
      })}
    </EnterLink>
  );
}

function ChaptersTab({ hrefs, library, subject }: IndexTabProps) {
  const t = useExtracted();
  const { index } = splitChapters(library.page.chapters);
  // The map a finished chapter gets is claimed like any other, so it waits while the maps are used up.
  const getsNone = useShownStop(library) !== null || library.page.chapters.length === 0;

  const groups = groupBySubject(index).map((group) => ({
    ...group,
    rows: group.rows.map((chapter) => ({
      key: chapter.chapterId,
      node: <ChapterMapRow chapter={chapter} study={hrefs.study} />,
    })),
  }));

  if (index.length === 0) {
    return (
      <EmptyTab>
        {getsNone
          ? t("No chapter maps yet.")
          : t("No chapter maps yet. Every chapter you finish gets one.")}
      </EmptyTab>
    );
  }

  return <MindMapIndex groups={groups} label={t("Chapter maps")} opensAt={subject} />;
}

function LessonsTab({ hrefs, library, subject }: IndexTabProps) {
  const t = useExtracted();
  const { chapters, lessonGroups } = library.page;

  const rows = lessonGroups.flatMap((group): LessonGroupRowData[] => {
    const chapter = chapters.find((candidate) => candidate.chapterId === group.chapterId);
    return chapter ? [{ ...group, ...chapter }] : [];
  });

  if (rows.length === 0) {
    return <EmptyTab>{t("No lesson maps yet. Every lesson ends with one.")}</EmptyTab>;
  }

  const groups = groupBySubject(rows).map((group) => ({
    ...group,
    rows: group.rows.map((row) => ({
      key: row.chapterId,
      node: <LessonGroupRow group={row} study={hrefs.study} />,
    })),
  }));

  return <MindMapIndex groups={groups} label={t("Lesson maps by chapter")} opensAt={subject} />;
}

function SavedTab({ hrefs, library }: TabProps) {
  const t = useExtracted();
  const unavailableId = useId();
  const { chapters } = library.page;
  const { rows } = library.saved;

  const open = rows.filter((entry) => entry.available);
  const gone = rows.filter((entry) => !entry.available);

  const toggle = (entry: (typeof rows)[number]) =>
    library.saves.toggle({ saved: true, target: entry });

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-8">
        <EmptyTab>{t("Use the bookmark on a map to keep it here.")}</EmptyTab>
        <BookmarkHint kind="map" />
      </div>
    );
  }

  return (
    <>
      {open.length > 0 && (
        <ListGroup as="ul" aria-label={t("Saved maps")}>
          {open.map((entry) => (
            <li key={toSavedMapKey(entry)}>
              <SavedMapRow
                onToggle={() => toggle(entry)}
                saved={{
                  ...entry,
                  thumbnailUrl:
                    chapters.find((chapter) => chapter.chapterId === entry.chapterId)
                      ?.thumbnailUrl ?? null,
                }}
                study={hrefs.study}
                isSaved={library.saves.isSaved({ saved: true, target: entry })}
              />
            </li>
          ))}
        </ListGroup>
      )}

      {gone.length > 0 && (
        <PageSection aria-labelledby={unavailableId}>
          <PageSectionHeader>
            <PageSectionTitle id={unavailableId}>{t("No longer available")}</PageSectionTitle>
          </PageSectionHeader>
          <ListGroup as="ul">
            {gone.map((entry) => (
              <li key={toSavedMapKey(entry)}>
                <UnavailableMapRow onRemove={() => toggle(entry)} saved={entry} />
              </li>
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}

function useTabLabels(): Record<MindMapsPageTab, string> {
  const t = useExtracted();

  return {
    chapters: t({
      description: "A tab's name: the mind maps of the goal's chapters, one per chapter.",
      message: "Chapter maps",
    }),
    lessons: t({
      description: "A tab's name: the small mind maps of single lessons, grouped by chapter.",
      message: "Lesson maps",
    }),
    saved: t({
      description: "[saved-tab] A tab's name: the list of mind maps the learner saved.",
      id: "mindMapsSavedTab",
      message: "Saved",
    }),
    yours: t({
      description:
        "A tab's name on the Mind maps page: the maps the learner made themselves from a topic or their own material.",
      message: "Yours",
    }),
  };
}

/**
 * Tabs switch on the page: a copy of the page from the server, such as one a link prefetched, can
 * predate the learner's taps and undo them.
 */
function showTab(tab: MindMapsPageTab) {
  globalThis.history.pushState(null, "", buildPageTabHref({ page: "", tab }));
}

export function MindMapsScreen({
  actions,
  hrefs,
  listed,
  mindMaps,
  subject,
  tab,
  tier,
  yours,
}: {
  actions: MindMapLibraryActions;
  hrefs: MindMapsHrefs;
  /** The learner's sidebar lists the page (`places.mindMaps`), so from `lg` it has no way back. */
  listed: boolean;
  mindMaps: MindMapsPage;
  /** The subject the page was opened from, whose maps start unfolded. */
  subject: string | null;
  /**
   * The tab in the page's address, which a tab switch changes in place. Null opens the tab the
   * server picks: the first one with maps to show.
   */
  tab: MindMapsPageTab | null;
  tier: EntitlementTier;
  yours: YoursTab;
}) {
  const t = useExtracted();
  const labels = useTabLabels();
  const library = useMindMapsLibrary({ actions, served: mindMaps });
  const { page } = library;
  const counts = { ...countTabs(page, library.saved.listed), yours: yours.maps.length };
  const goalMaps = MIND_MAP_TABS.some((name) => counts[name] > 0);
  const current = tab ?? (goalMaps || yours.maps.length === 0 ? page.firstTab : YOURS_TAB);

  const { notMade } = splitChapters(page.chapters);

  const deck = current === "saved" ? library.saved.deck : counts[current];

  const study = current !== YOURS_TAB && deck > 0 && (
    <StudyLink goalId={page.goal.id} study={hrefs.study} view={current} />
  );

  return (
    <DetailLayout
      aside={notMade.length > 0 && <NotMadeYet chapters={notMade} library={library} tier={tier} />}
      asideClassName={current === "chapters" ? undefined : "max-[72rem]:hidden"}
      asideLabel={t("Chapters with no map yet")}
      bar={
        <LearnPageBar
          back={{ href: hrefs.back }}
          listed={listed ? "learner" : undefined}
          root
          title={t("Mind maps")}
        />
      }
      bottomBar={
        study && (
          <BottomBar>
            <BottomBarActions>{study}</BottomBarActions>
          </BottomBar>
        )
      }
      data-slot="mind-maps"
    >
      <DetailAside>
        <MindMapsTitle
          maker={yours.maker}
          newMap={current !== YOURS_TAB || yours.maps.length > 0}
        />
      </DetailAside>

      <PageTabsGroup>
        <PageTabs data-slot="mind-maps-tabs" label={t("Mind maps")}>
          {PAGE_TABS.map((name) => (
            <PageTab
              count={counts[name]}
              current={name === current}
              href={buildPageTabHref({ page: hrefs.page, tab: name })}
              key={name}
              onSelect={() => showTab(name)}
            >
              {labels[name]}
            </PageTab>
          ))}
        </PageTabs>

        <DetailContent>
          {current === "chapters" && (
            <ChaptersTab hrefs={hrefs} library={library} subject={subject} />
          )}
          {current === "lessons" && (
            <LessonsTab hrefs={hrefs} library={library} subject={subject} />
          )}
          {current === "saved" && <SavedTab hrefs={hrefs} library={library} />}
          {current === YOURS_TAB && (
            <OwnMindMapsList href={yours.href} maker={yours.maker} maps={yours.maps} />
          )}
        </DetailContent>
      </PageTabsGroup>
    </DetailLayout>
  );
}
